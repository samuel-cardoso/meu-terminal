import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CLAUDE_STATUS_FILE } from './claude'
import { ClaudeBridge, shellQuote, STATUS_DIR_VARIABLE } from './claude-bridge'

const run = promisify(execFile)

describe('shellQuote', () => {
  it('quotes spaces and single quotes', () => {
    expect(shellQuote('/a b/it’s')).toBe(`'/a b/it’s'`)
    expect(shellQuote("/a/it's")).toBe(`'/a/it'\\''s'`)
  })
})

describe('ClaudeBridge', () => {
  let root: string
  let configDir: string
  let bridge: ClaudeBridge

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'meu terminal bridge-'))
    configDir = join(root, '.claude')
    bridge = new ClaudeBridge({
      binDir: join(root, 'data', 'bin'),
      dataDir: join(root, 'data'),
      configDir
    })
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const settings = async (): Promise<Record<string, unknown>> =>
    JSON.parse(await readFile(bridge.settingsPath, 'utf8')) as Record<string, unknown>

  const writeSettings = async (value: unknown): Promise<void> => {
    await mkdir(configDir, { recursive: true })
    await writeFile(bridge.settingsPath, JSON.stringify(value))
  }

  it('sets up a status line when there was none, and removes it again', async () => {
    await writeSettings({ theme: 'dark' })
    await expect(bridge.isLinked()).resolves.toBe(false)
    await expect(bridge.link()).resolves.toEqual({ ok: true, linked: true })
    expect(await settings()).toEqual({
      theme: 'dark',
      statusLine: { type: 'command', command: bridge.command }
    })
    expect((await stat(bridge.scriptPath)).mode & 0o111).not.toBe(0)
    await expect(bridge.isLinked()).resolves.toBe(true)

    await expect(bridge.unlink()).resolves.toEqual({ ok: true, linked: false })
    expect(await settings()).toEqual({ theme: 'dark' })
  })

  it('creates the settings file when Claude Code has none yet', async () => {
    await expect(bridge.link()).resolves.toEqual({ ok: true, linked: true })
    expect(await settings()).toEqual({ statusLine: { type: 'command', command: bridge.command } })
  })

  it('keeps the user’s own status line running and puts it back on undo', async () => {
    const theirs = { type: 'command', command: 'cat >/dev/null; printf mine', padding: 2 }
    await writeSettings({ statusLine: theirs })
    await bridge.link()
    expect((await settings()).statusLine).toEqual({
      type: 'command',
      command: bridge.command,
      padding: 2
    })

    const statusDir = join(root, 'status')
    await mkdir(statusDir)
    const input = JSON.stringify({ model: { display_name: 'Lyra' } })
    const child = run('sh', ['-c', `printf '%s' '${input}' | ${bridge.command}`], {
      env: { ...process.env, [STATUS_DIR_VARIABLE]: statusDir }
    })
    const { stdout } = await child
    expect(stdout).toBe('mine')
    expect(await readFile(join(statusDir, CLAUDE_STATUS_FILE), 'utf8')).toBe(input)

    await bridge.unlink()
    expect((await settings()).statusLine).toEqual(theirs)
  })

  it('writes nothing outside Meu Terminal', async () => {
    await bridge.link()
    const statusDir = join(root, 'status')
    await mkdir(statusDir)
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([key]) => key !== STATUS_DIR_VARIABLE)
    )
    const { stdout } = await run('sh', ['-c', `printf '{}' | ${bridge.command}`], { env })
    expect(stdout).toBe('')
    await expect(stat(join(statusDir, CLAUDE_STATUS_FILE))).rejects.toThrow()
  })

  it('leaves broken settings alone', async () => {
    await mkdir(configDir, { recursive: true })
    await writeFile(bridge.settingsPath, '{ "theme": ')
    await expect(bridge.canLink()).resolves.toBe(false)
    await expect(bridge.link()).resolves.toEqual({ ok: false, reason: 'invalid-settings' })
    expect(await readFile(bridge.settingsPath, 'utf8')).toBe('{ "theme": ')
  })

  it('does not undo a status line it did not set', async () => {
    await writeSettings({ statusLine: { type: 'command', command: 'other' } })
    await expect(bridge.unlink()).resolves.toEqual({ ok: false, reason: 'not-ours' })
    expect((await settings()).statusLine).toEqual({ type: 'command', command: 'other' })
  })
})

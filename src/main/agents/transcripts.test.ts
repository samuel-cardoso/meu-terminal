import { appendFile, mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  applyClaudeLine,
  applyCodexLine,
  claudeProjectDir,
  emptyDigest,
  findTranscript,
  patchFiles,
  TranscriptFollower
} from './transcripts'

const cwd = '/Users/ana/code/aurora-api'
const at = '2026-12-18T10:00:00.000Z'
const claude = (entry: unknown): string => JSON.stringify(entry)

describe('applyClaudeLine', () => {
  it('keeps the task, the steps and the files it edits', () => {
    const digest = emptyDigest()
    const lines = [
      claude({
        type: 'user',
        timestamp: at,
        message: { role: 'user', content: '<command-name>/clear</command-name>' }
      }),
      claude({
        type: 'user',
        timestamp: at,
        message: { role: 'user', content: 'Add paging to   the orbits route' }
      }),
      claude({
        type: 'assistant',
        timestamp: at,
        message: {
          role: 'assistant',
          content: [
            { type: 'text', text: 'Sure.' },
            { type: 'tool_use', name: 'Read', input: { file_path: `${cwd}/src/routes/orbits.ts` } },
            { type: 'tool_use', name: 'Edit', input: { file_path: `${cwd}/src/routes/orbits.ts` } },
            { type: 'tool_use', name: 'Bash', input: { command: 'npm test -- orbits' } }
          ]
        }
      }),
      claude({
        type: 'user',
        timestamp: at,
        message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] }
      }),
      claude({
        type: 'assistant',
        timestamp: at,
        message: {
          role: 'assistant',
          content: [{ type: 'tool_use', name: 'Write', input: { file_path: 'docs/paging.md' } }]
        }
      }),
      'not json'
    ]
    for (const line of lines) applyClaudeLine(digest, line, cwd, 0)
    expect(digest.task).toBe('Add paging to the orbits route')
    expect(digest.files).toEqual([`${cwd}/docs/paging.md`, `${cwd}/src/routes/orbits.ts`])
    expect(digest.events.map((event) => event.text)).toEqual([
      'You: Add paging to the orbits route',
      'Read src/routes/orbits.ts',
      'Edit src/routes/orbits.ts',
      'Bash: npm test -- orbits',
      'Write docs/paging.md'
    ])
    expect(digest.events[0]?.at).toBe(Date.parse(at))
  })
})

describe('applyCodexLine', () => {
  it('reads user messages, commands and patches', () => {
    const digest = emptyDigest()
    const item = (payload: unknown): string =>
      JSON.stringify({ timestamp: at, type: 'response_item', payload })
    applyCodexLine(
      digest,
      item({
        type: 'message',
        role: 'user',
        content: [{ type: 'input_text', text: '<environment_context>…' }]
      }),
      cwd,
      0
    )
    applyCodexLine(
      digest,
      item({
        type: 'message',
        role: 'user',
        content: [{ type: 'input_text', text: 'Fix the flaky test' }]
      }),
      cwd,
      0
    )
    applyCodexLine(
      digest,
      item({
        type: 'function_call',
        name: 'shell',
        arguments: JSON.stringify({ command: ['bash', '-lc', 'npm test'] })
      }),
      cwd,
      0
    )
    applyCodexLine(
      digest,
      item({
        type: 'custom_tool_call',
        name: 'apply_patch',
        input: '*** Begin Patch\n*** Update File: src/lib/stars.ts\n@@\n-a\n+b\n*** End Patch'
      }),
      cwd,
      0
    )
    expect(digest.task).toBe('Fix the flaky test')
    expect(digest.files).toEqual([`${cwd}/src/lib/stars.ts`])
    expect(digest.events.map((event) => event.text)).toEqual([
      'You: Fix the flaky test',
      'Run: npm test',
      'Edit src/lib/stars.ts'
    ])
  })

  it('finds every file in a patch, moves included', () => {
    expect(
      patchFiles(
        '*** Add File: a.ts\n*** Delete File: b.ts\n*** Update File: c.ts\n*** Move to: d.ts\n'
      )
    ).toEqual(['a.ts', 'b.ts', 'c.ts', 'd.ts'])
  })
})

describe('transcript files', () => {
  let home: string
  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), 'meu-terminal-agents-'))
  })
  afterEach(async () => {
    await rm(home, { recursive: true, force: true })
  })

  it('follows a log as it grows, line by line', async () => {
    const file = join(home, 'log.jsonl')
    const line = (text: string) =>
      claude({ type: 'user', timestamp: at, message: { role: 'user', content: text } })
    const second = line('second')
    await writeFile(file, `${line('first')}\n${second.slice(0, 20)}`)
    const follower = new TranscriptFollower(file, 'claude', cwd)
    await follower.read(0)
    expect(follower.digest.events).toHaveLength(1)
    await appendFile(file, `${second.slice(20)}\n`)
    await follower.read(0)
    expect(follower.digest.events.map((event) => event.text)).toEqual(['You: first', 'You: second'])
  })

  it("finds Claude Code's newest log for a folder", async () => {
    const dir = claudeProjectDir(home, '/Users/ana/code/aurora-api')
    expect(dir).toBe(join(home, '.claude', 'projects', '-Users-ana-code-aurora-api'))
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'old.jsonl'), '')
    await writeFile(join(dir, 'new.jsonl'), '')
    const past = new Date(Date.now() - 60_000)
    await utimes(join(dir, 'old.jsonl'), past, past)
    expect(
      await findTranscript('claude', home, '/Users/ana/code/aurora-api', Date.now() - 10_000)
    ).toBe(join(dir, 'new.jsonl'))
    expect(await findTranscript('claude', home, '/elsewhere', 0)).toBeNull()
  })

  it("finds today's Codex log started in the folder", async () => {
    const now = new Date()
    const dir = join(
      home,
      '.codex',
      'sessions',
      String(now.getFullYear()),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0')
    )
    await mkdir(dir, { recursive: true })
    const meta = (folder: string) =>
      JSON.stringify({ type: 'session_meta', payload: { cwd: folder } })
    await writeFile(join(dir, 'rollout-a.jsonl'), `${meta('/other')}\n`)
    await writeFile(join(dir, 'rollout-b.jsonl'), `${meta(cwd)}\n`)
    expect(await findTranscript('codex', home, cwd, Date.now() - 10_000)).toBe(
      join(dir, 'rollout-b.jsonl')
    )
  })
})

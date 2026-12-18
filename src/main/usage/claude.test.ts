import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  CLAUDE_STATUS_FILE,
  claudeConfigDir,
  ClaudeUsageReader,
  friendlyModel,
  modelFromTranscript,
  readClaudeStatus
} from './claude'

const status = {
  session_id: 'abc',
  model: { id: 'claude-lyra-3-2-20260101', display_name: 'Lyra' },
  rate_limits: {
    five_hour: { used_percentage: 23.5, resets_at: 1_800_000_000 },
    seven_day: { used_percentage: 41.2, resets_at: 1_800_400_000 }
  }
}

describe('friendlyModel', () => {
  it('shortens Claude model ids', () => {
    expect(friendlyModel('claude-lyra-3-2-20260101')).toBe('Lyra 3.2')
    expect(friendlyModel('claude-2-5-vega-20250101')).toBe('Vega 2.5')
    expect(friendlyModel('claude-orion-4')).toBe('Orion 4')
    expect(friendlyModel('claude-orion-4[1m]')).toBe('Orion 4')
  })

  it('leaves other ids as they are', () => {
    expect(friendlyModel('codex-test-2')).toBe('codex-test-2')
    expect(friendlyModel('claude-')).toBe('claude-')
  })
})

describe('readClaudeStatus', () => {
  it('reads the model and both limits', () => {
    expect(readClaudeStatus(status, 5)).toEqual({
      tool: 'claude',
      model: 'Lyra',
      session: { usedPercent: 23.5, resetsAt: 1_800_000_000_000 },
      week: { usedPercent: 41.2, resetsAt: 1_800_400_000_000 },
      updatedAt: 5
    })
  })

  it('keeps the model when the plan shares no limits', () => {
    expect(readClaudeStatus({ model: { id: 'claude-lyra-3-2' } }, 5)).toMatchObject({
      model: 'Lyra 3.2',
      session: null,
      week: null
    })
  })
})

describe('modelFromTranscript', () => {
  it('takes the newest real reply', () => {
    const lines = [
      JSON.stringify({ type: 'assistant', message: { model: '<synthetic>' } }),
      JSON.stringify({ type: 'user', message: { content: 'hi "assistant"' } }),
      JSON.stringify({ type: 'assistant', message: { model: 'claude-lyra-3-2-20260101' } }),
      JSON.stringify({ type: 'assistant', message: { model: 'claude-orion-1' } })
    ]
    expect(modelFromTranscript(lines)).toBe('Lyra 3.2')
    expect(modelFromTranscript([])).toBeNull()
  })
})

describe('ClaudeUsageReader', () => {
  let root: string
  let statusDir: string
  let configDir: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'meu-terminal-claude-'))
    statusDir = join(root, 'status')
    configDir = join(root, '.claude')
    await mkdir(statusDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const reader = () => new ClaudeUsageReader({ statusDir, configDir })

  it('reads what the bridge wrote', async () => {
    const file = join(statusDir, CLAUDE_STATUS_FILE)
    await writeFile(file, JSON.stringify(status))
    await utimes(file, 1000, 1000)
    await expect(reader().read()).resolves.toMatchObject({
      model: 'Lyra',
      session: { usedPercent: 23.5 },
      updatedAt: 1_000_000
    })
  })

  it('falls back to the model of the newest transcript', async () => {
    const write = async (project: string, model: string, mtime: number) => {
      const dir = join(configDir, 'projects', project)
      await mkdir(dir, { recursive: true })
      const file = join(dir, 'session.jsonl')
      await writeFile(file, `${JSON.stringify({ type: 'assistant', message: { model } })}\n`)
      await utimes(file, mtime, mtime)
    }
    await write('-Users-ana-code-aurora-api', 'claude-orion-1', 100)
    await write('-Users-ana-code-nebula-web', 'claude-lyra-3-2', 200)
    await expect(reader().read()).resolves.toEqual({
      tool: 'claude',
      model: 'Lyra 3.2',
      session: null,
      week: null,
      updatedAt: 200_000
    })
  })

  it('gives null with nothing to read', async () => {
    await writeFile(join(statusDir, CLAUDE_STATUS_FILE), 'not json')
    await expect(reader().read()).resolves.toBeNull()
  })

  it('follows CLAUDE_CONFIG_DIR', () => {
    expect(claudeConfigDir('/home/ana', {})).toBe('/home/ana/.claude')
    expect(claudeConfigDir('/home/ana', { CLAUDE_CONFIG_DIR: '/cfg' })).toBe('/cfg')
  })
})

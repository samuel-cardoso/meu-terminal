import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { codexSessionsDir, readCodexLines, readCodexUsage } from './codex'

const line = (entry: unknown): string => JSON.stringify(entry)
const at = '2026-12-18T10:00:00.000Z'
const atMs = Date.parse(at)

const turnContext = (model: string) =>
  line({ timestamp: at, type: 'turn_context', payload: { model, effort: 'medium' } })

const tokenCount = (rateLimits: unknown, timestamp = at) =>
  line({
    timestamp,
    type: 'event_msg',
    payload: { type: 'token_count', info: { total_token_usage: {} }, rate_limits: rateLimits }
  })

const limits = {
  primary: { used_percent: 23, window_minutes: 300, resets_at: 1_800_000_000 },
  secondary: { used_percent: 41, window_minutes: 10080, resets_at: 1_800_400_000 },
  plan_type: 'plus'
}

describe('readCodexLines', () => {
  it('takes the newest limits and model', () => {
    const lines = [
      tokenCount(limits),
      turnContext('codex-test-2'),
      tokenCount({ primary: { used_percent: 5, window_minutes: 300, resets_at: 1 } }),
      turnContext('codex-test-1')
    ]
    expect(readCodexLines(lines)).toEqual({
      model: 'codex-test-2',
      session: { usedPercent: 23, resetsAt: 1_800_000_000_000 },
      week: { usedPercent: 41, resetsAt: 1_800_400_000_000 },
      at: atMs,
      found: true
    })
  })

  it('sorts the windows by their length rather than their place', () => {
    const swapped = { primary: limits.secondary, secondary: limits.primary }
    const reading = readCodexLines([tokenCount(swapped)])
    expect(reading.session?.usedPercent).toBe(23)
    expect(reading.week?.usedPercent).toBe(41)
  })

  it('reads older logs that count the reset in seconds from the line', () => {
    const reading = readCodexLines([
      tokenCount({ primary: { used_percent: 12, window_minutes: 300, resets_in_seconds: 600 } })
    ])
    expect(reading.session).toEqual({ usedPercent: 12, resetsAt: atMs + 600_000 })
  })

  it('skips token counts without limits and broken lines', () => {
    const reading = readCodexLines([
      '{"type":"event_msg","payload":{"type":"token_count","rate_limits":',
      tokenCount(null),
      turnContext('codex-test-3')
    ])
    expect(reading).toMatchObject({ found: false, model: 'codex-test-3' })
  })
})

describe('readCodexUsage', () => {
  let home: string

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), 'meu-terminal-codex-'))
  })

  afterEach(async () => {
    await rm(home, { recursive: true, force: true })
  })

  async function log(day: string, name: string, lines: string[], mtime: number): Promise<void> {
    const dir = join(codexSessionsDir(home, {}), ...day.split('/'))
    await mkdir(dir, { recursive: true })
    const file = join(dir, name)
    await writeFile(file, `${lines.join('\n')}\n`)
    await utimes(file, mtime / 1000, mtime / 1000)
  }

  it('reads the newest log that has limits', async () => {
    await log('2026/12/17', 'rollout-old.jsonl', [turnContext('codex-old'), tokenCount(limits)], 1)
    await log('2026/12/18', 'rollout-new.jsonl', [turnContext('codex-new')], 2_000_000)
    await expect(readCodexUsage(home, {})).resolves.toEqual({
      tool: 'codex',
      model: 'codex-new',
      session: { usedPercent: 23, resetsAt: 1_800_000_000_000 },
      week: { usedPercent: 41, resetsAt: 1_800_400_000_000 },
      updatedAt: atMs
    })
  })

  it('follows CODEX_HOME', () => {
    const custom = join(home, 'custom')
    expect(codexSessionsDir(home, { CODEX_HOME: custom })).toBe(join(custom, 'sessions'))
  })

  it('gives null when Codex has written no limits', async () => {
    await expect(readCodexUsage(home, {})).resolves.toBeNull()
    await log('2026/12/18', 'rollout-a.jsonl', [turnContext('codex-new')], 1)
    await expect(readCodexUsage(home, {})).resolves.toBeNull()
  })
})

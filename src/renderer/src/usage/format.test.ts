import { describe, expect, it } from 'vitest'
import { getMessages } from '@renderer/i18n/messages'
import type { ToolUsage } from '@shared/usage'
import { chipTool, formatSpan, percentText, resetText } from './format'

const t = getMessages(['en-US'])
const MIN = 60_000

describe('formatSpan', () => {
  it('reads minutes, hours and days', () => {
    expect(formatSpan(10_000)).toBe('1 min')
    expect(formatSpan(45 * MIN)).toBe('45 min')
    expect(formatSpan(120 * MIN)).toBe('2 h')
    expect(formatSpan(130 * MIN)).toBe('2 h 10 min')
    expect(formatSpan(3 * 24 * 60 * MIN)).toBe('3 d')
    expect(formatSpan((3 * 24 + 4) * 60 * MIN)).toBe('3 d 4 h')
  })
})

describe('resetText', () => {
  it('gives the clock time today and the day otherwise', () => {
    const now = new Date(2026, 11, 18, 9, 0).getTime()
    expect(resetText(now + 130 * MIN, now, t)).toMatch(/^Resets at .+ · in 2 h 10 min$/)
    expect(resetText(now + 3 * 24 * 60 * MIN, now, t)).toMatch(/^Resets \S.* · in 3 d$/)
    expect(resetText(now + 3 * 24 * 60 * MIN, now, t)).not.toMatch(/^Resets at/)
  })
})

describe('chipTool', () => {
  const claude: ToolUsage = {
    tool: 'claude',
    model: 'Lyra',
    session: null,
    week: null,
    updatedAt: 1
  }
  const codex: ToolUsage = {
    tool: 'codex',
    model: 'codex-test',
    session: null,
    week: null,
    updatedAt: 2
  }

  it('prefers the agent on screen, else whichever wrote last', () => {
    const snapshot = { tools: [claude, codex], claudeLinked: true }
    expect(chipTool(snapshot, 'claude')).toBe(claude)
    expect(chipTool(snapshot, null)).toBe(codex)
    expect(chipTool({ tools: [claude], claudeLinked: true }, 'codex')).toBe(claude)
    expect(chipTool({ tools: [], claudeLinked: false }, null)).toBeNull()
  })
})

describe('percentText', () => {
  it('rounds', () => {
    expect(percentText(23.6)).toBe('24%')
  })
})

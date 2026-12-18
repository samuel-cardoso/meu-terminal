import { describe, expect, it, vi } from 'vitest'
import type { ToolUsage } from '@shared/usage'
import { UsageMonitor } from './monitor'

const codex: ToolUsage = {
  tool: 'codex',
  model: 'codex-test',
  session: { usedPercent: 10, resetsAt: 1 },
  week: null,
  updatedAt: 1
}

describe('UsageMonitor', () => {
  it('tells the windows only when something changed', async () => {
    let usage: ToolUsage | null = null
    const send = vi.fn()
    const monitor = new UsageMonitor({
      readClaude: () => Promise.resolve(null),
      readCodex: () => Promise.resolve(usage),
      isClaudeLinked: () => Promise.resolve(false),
      send
    })
    await monitor.tick()
    expect(send).not.toHaveBeenCalled()

    usage = codex
    await monitor.tick()
    await monitor.tick()
    expect(send).toHaveBeenCalledTimes(1)
    expect(monitor.current).toEqual({ tools: [codex], claudeLinked: false })
  })

  it('treats a failed read as nothing to show', async () => {
    const monitor = new UsageMonitor({
      readClaude: () => Promise.reject(new Error('no')),
      readCodex: () => Promise.resolve(codex),
      isClaudeLinked: () => Promise.reject(new Error('no')),
      send: vi.fn()
    })
    await expect(monitor.tick()).resolves.toEqual({ tools: [codex], claudeLinked: false })
  })

  it('shares a read that is already under way', async () => {
    const readCodex = vi.fn(() => Promise.resolve(codex))
    const monitor = new UsageMonitor({
      readClaude: () => Promise.resolve(null),
      readCodex,
      isClaudeLinked: () => Promise.resolve(true),
      send: vi.fn()
    })
    await Promise.all([monitor.tick(), monitor.tick()])
    expect(readCodex).toHaveBeenCalledTimes(1)
  })
})

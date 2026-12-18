import { describe, expect, it, vi } from 'vitest'
import type { AgentsSnapshot } from '@shared/agents'
import type { ShellInfo } from '../pty-manager'
import { parseProcessList } from './detect'
import { AgentMonitor } from './monitor'

function setup(overrides: Partial<ShellInfo> = {}) {
  let now = 100_000
  const shell: ShellInfo = {
    id: 'pty-1',
    ownerId: 7,
    pid: 10,
    cwd: '/code/aurora-api',
    lastOutputAt: now,
    question: null,
    ...overrides
  }
  let table = '10 1 /bin/zsh -l\n11 10 claude\n'
  const sent: [number, AgentsSnapshot][] = []
  const write = vi.fn()
  const monitor = new AgentMonitor({
    shells: () => [shell],
    processes: () => Promise.resolve(parseProcessList(table)),
    processCwd: () => Promise.resolve(null),
    findTranscript: () => Promise.resolve(null),
    write,
    send: (ownerId, snapshot) => {
      sent.push([ownerId, snapshot])
    },
    now: () => now
  })
  return {
    monitor,
    shell,
    sent,
    write,
    advance: (ms: number) => {
      now += ms
    },
    setTable: (text: string) => {
      table = text
    }
  }
}

describe('AgentMonitor', () => {
  it('reports an agent to its own window, and only when something changed', async () => {
    const { monitor, sent } = setup()
    await monitor.tick()
    await monitor.tick()
    expect(sent).toHaveLength(1)
    expect(sent[0]?.[0]).toBe(7)
    expect(sent[0]?.[1].agents).toEqual([
      expect.objectContaining({ ptyId: 'pty-1', kind: 'claude', status: 'working', question: null })
    ])
  })

  it('goes idle when quiet, and says when the agent asks something', async () => {
    const { monitor, sent, shell, advance } = setup()
    advance(10_000)
    await monitor.tick()
    expect(sent.at(-1)?.[1].agents[0]?.status).toBe('idle')
    shell.question = 'Do you want to proceed?'
    await monitor.tick()
    expect(sent.at(-1)?.[1].agents[0]).toMatchObject({
      status: 'waiting',
      question: 'Do you want to proceed?',
      waitingSince: 110_000
    })
  })

  it('answers only while asked, with the keys of that agent', async () => {
    const { monitor, shell, write } = setup()
    await monitor.tick()
    expect(monitor.answer(7, 'pty-1', 'yes')).toBe(false)
    shell.question = 'Do you want to proceed?'
    expect(monitor.answer(8, 'pty-1', 'yes')).toBe(false)
    expect(monitor.answer(7, 'pty-1', 'no')).toBe(true)
    expect(write).toHaveBeenCalledWith(7, 'pty-1', '\x1b')
  })

  it('says when the agent is gone', async () => {
    const { monitor, sent, setTable } = setup()
    await monitor.tick()
    setTable('10 1 /bin/zsh -l\n')
    await monitor.tick()
    expect(sent.at(-1)?.[1].agents).toEqual([])
    await monitor.tick()
    expect(sent).toHaveLength(2)
  })
})

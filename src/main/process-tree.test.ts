import { describe, expect, it } from 'vitest'
import {
  descendantsOf,
  parseProcessTable,
  stopProcessTree,
  type ProcessControl
} from './process-tree'

describe('process table', () => {
  it('finds every descendant, not just children', () => {
    const table = parseProcessTable(`
      1     0
      10    1
      11   10
      12   11
      13   10
      20    1
    `)
    expect(descendantsOf(10, table)).toEqual([11, 13, 12])
    expect(descendantsOf(20, table)).toEqual([])
  })

  it('skips lines it cannot read', () => {
    expect(parseProcessTable('PID PPID\n  5 1\n\n').get(1)).toEqual([5])
  })
})

/** A fake system where each process dies on the signals listed for it. */
function fakeSystem(diesOn: Record<number, NodeJS.Signals[]>, table: string) {
  const alive = new Set(Object.keys(diesOn).map(Number))
  const sent: string[] = []
  const control: ProcessControl = {
    readTable: () => Promise.resolve(parseProcessTable(table)),
    kill: (pid, signal) => {
      if (signal === 0) {
        if (!alive.has(pid)) throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' })
        return
      }
      sent.push(`${String(pid)}:${signal}`)
      if (pid > 0 && diesOn[pid]?.includes(signal)) alive.delete(pid)
    },
    wait: () => Promise.resolve()
  }
  return { control, alive, sent }
}

describe('stopProcessTree', () => {
  it('stops with Ctrl-C when the processes listen to it', async () => {
    const { control, alive, sent } = fakeSystem({ 10: ['SIGINT'], 11: ['SIGINT'] }, '11 10')
    await stopProcessTree(10, control)
    expect(alive.size).toBe(0)
    expect(sent).toEqual(['-10:SIGINT', '10:SIGINT', '11:SIGINT'])
  })

  it('escalates to SIGTERM and SIGKILL for stubborn children', async () => {
    const { control, alive, sent } = fakeSystem(
      { 10: ['SIGINT'], 11: ['SIGTERM'], 12: ['SIGKILL'] },
      '11 10\n12 11'
    )
    await stopProcessTree(10, control)
    expect(alive.size).toBe(0)
    expect(sent).toContain('12:SIGKILL')
    expect(sent.filter((entry) => entry.startsWith('10:'))).toEqual(['10:SIGINT'])
  })

  it('does nothing when the process is already gone', async () => {
    const { control, sent } = fakeSystem({}, '')
    await stopProcessTree(99, control)
    expect(sent).toEqual([])
  })
})

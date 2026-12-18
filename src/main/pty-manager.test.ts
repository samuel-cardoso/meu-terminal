import { spawn as spawnNodePty } from 'node-pty'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PtyManager, type PtyProcess, type SpawnRequest } from './pty-manager'

let nextPid = 100

class FakePty implements PtyProcess {
  readonly pid = nextPid++
  dataListeners: ((data: string) => void)[] = []
  exitListeners: ((event: { exitCode: number }) => void)[] = []
  written: string[] = []
  size: [number, number] | null = null
  killed = false

  onData(listener: (data: string) => void) {
    this.dataListeners.push(listener)
    return {
      dispose: () => (this.dataListeners = this.dataListeners.filter((l) => l !== listener))
    }
  }

  onExit(listener: (event: { exitCode: number }) => void) {
    this.exitListeners.push(listener)
    return {
      dispose: () => (this.exitListeners = this.exitListeners.filter((l) => l !== listener))
    }
  }

  write(data: string) {
    this.written.push(data)
  }

  resize(cols: number, rows: number) {
    this.size = [cols, rows]
  }

  kill() {
    this.killed = true
  }

  emit(data: string) {
    for (const listener of this.dataListeners) listener(data)
  }

  exit(exitCode: number) {
    for (const listener of this.exitListeners) listener({ exitCode })
  }
}

function setup() {
  const ptys: FakePty[] = []
  const requests: SpawnRequest[] = []
  const onData = vi.fn()
  const onExit = vi.fn()
  const stopTree = vi.fn((pid: number) => {
    ptys.find((pty) => pty.pid === pid)?.exit(130)
    return Promise.resolve()
  })
  const terminateTree = vi.fn()
  const manager = new PtyManager({
    stopTree,
    terminateTree,
    spawn: (request) => {
      requests.push(request)
      const pty = new FakePty()
      ptys.push(pty)
      return pty
    },
    shell: { file: '/bin/zsh', args: ['-l'] },
    env: () => ({ TERM: 'xterm-256color' }),
    defaultCwd: () => '/home/ada',
    onData,
    onExit,
    flushInterval: 5
  })
  return { manager, ptys, requests, onData, onExit, stopTree, terminateTree }
}

describe('PtyManager', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('spawns the shell with the size, folder and environment', () => {
    const { manager, requests } = setup()
    const created = manager.create(1, { cols: 100, rows: 30 })
    expect(created.shell).toBe('/bin/zsh')
    expect(requests[0]).toEqual({
      file: '/bin/zsh',
      args: ['-l'],
      cols: 100,
      rows: 30,
      cwd: '/home/ada',
      env: { TERM: 'xterm-256color' }
    })
  })

  it('lists shells with an approval question until a key is typed', () => {
    const { manager, ptys } = setup()
    const shell = manager.create(1, { cols: 80, rows: 24, cwd: '/home/ada/code' })
    manager.create(1, { cols: 80, rows: 24, command: 'npm run dev' })
    const pty = ptys[0]
    pty?.emit('Edit src/app.ts\r\nDo you want to make this edit to app.ts?\r\n❯ 1. Yes')
    expect(manager.shells()).toEqual([
      expect.objectContaining({
        id: shell.id,
        cwd: '/home/ada/code',
        question: 'Edit src/app.ts · Do you want to make this edit to app.ts?'
      })
    ])
    // A focus report is not an answer.
    manager.write(1, shell.id, '\x1b[I')
    expect(manager.shells()[0]?.question).not.toBeNull()
    manager.write(1, shell.id, '\r')
    expect(manager.shells()[0]?.question).toBeNull()
    pty?.emit('Working…')
    expect(manager.shells()[0]?.question).toBeNull()
  })

  it('batches output into one message', () => {
    vi.useFakeTimers()
    const { manager, ptys, onData } = setup()
    const { id } = manager.create(1, { cols: 80, rows: 24 })
    ptys[0]?.emit('a')
    ptys[0]?.emit('b')
    expect(onData).not.toHaveBeenCalled()
    vi.advanceTimersByTime(5)
    expect(onData).toHaveBeenCalledExactlyOnceWith(1, id, 'ab')
  })

  it('flushes pending output before reporting the exit', () => {
    vi.useFakeTimers()
    const { manager, ptys, onData, onExit } = setup()
    const { id } = manager.create(1, { cols: 80, rows: 24 })
    ptys[0]?.emit('bye')
    ptys[0]?.exit(0)
    expect(onData).toHaveBeenCalledWith(1, id, 'bye')
    expect(onExit).toHaveBeenCalledWith(1, id, 0)
    expect(manager.size).toBe(0)
  })

  it('ignores writes and resizes from another window', () => {
    const { manager, ptys } = setup()
    const { id } = manager.create(1, { cols: 80, rows: 24 })
    manager.write(2, id, 'rm -rf ~\r')
    manager.resize(2, id, 10, 10)
    manager.kill(2, id)
    expect(ptys[0]?.written).toEqual([])
    expect(ptys[0]?.size).toBeNull()
    expect(ptys[0]?.killed).toBe(false)

    manager.write(1, id, 'ls\r')
    manager.resize(1, id, 120, 40)
    expect(ptys[0]?.written).toEqual(['ls\r'])
    expect(ptys[0]?.size).toEqual([120, 40])
  })

  it('kills every session of a window', () => {
    const { manager, ptys } = setup()
    manager.create(1, { cols: 80, rows: 24 })
    manager.create(1, { cols: 80, rows: 24 })
    manager.create(2, { cols: 80, rows: 24 })
    manager.killOwnedBy(1)
    expect(ptys.map((p) => p.killed)).toEqual([true, true, false])
    expect(manager.size).toBe(1)
  })
})

describe.skipIf(process.platform === 'win32')('PtyManager with a real shell', () => {
  it('runs a command and reports its exit code', async () => {
    const output: string[] = []
    let resolveExit: (code: number) => void = () => undefined
    const exited = new Promise<number>((resolve) => {
      resolveExit = resolve
    })
    const manager = new PtyManager({
      spawn: ({ file, args, cols, rows, cwd, env }) =>
        spawnNodePty(file, args, { name: 'xterm-256color', cols, rows, cwd, env }),
      shell: { file: '/bin/sh', args: ['-c', 'printf "hello from the pty"; exit 3'] },
      env: () => ({ PATH: process.env.PATH ?? '/usr/bin:/bin' }),
      defaultCwd: () => process.cwd(),
      onData: (_owner, _id, data) => output.push(data),
      onExit: (_owner, _id, code) => {
        resolveExit(code)
      }
    })
    manager.create(1, { cols: 80, rows: 24 })
    expect(await exited).toBe(3)
    expect(output.join('')).toContain('hello from the pty')
  })

  it('runs a command through the login shell', () => {
    const { manager, requests } = setup()
    manager.create(1, { cols: 80, rows: 24, cwd: '/code/aurora', command: 'npm run dev' })
    expect(requests[0]).toMatchObject({
      args: ['-l', '-c', 'npm run dev'],
      cwd: '/code/aurora'
    })
  })

  it('stops a command with its children and still reports the exit', async () => {
    const { manager, ptys, stopTree, onExit } = setup()
    const { id } = manager.create(1, { cols: 80, rows: 24, command: 'npm run dev' })
    await manager.stop(2, id)
    expect(stopTree).not.toHaveBeenCalled()
    await manager.stop(1, id)
    expect(stopTree).toHaveBeenCalledWith(ptys[0]?.pid)
    expect(onExit).toHaveBeenCalledWith(1, id, 130)
    expect(manager.size).toBe(0)
  })

  it('ends a command and its children when its window goes away', () => {
    const { manager, ptys, terminateTree } = setup()
    manager.create(1, { cols: 80, rows: 24, command: 'npm run dev' })
    manager.create(1, { cols: 80, rows: 24 })
    manager.killOwnedBy(1)
    expect(terminateTree).toHaveBeenCalledOnce()
    expect(terminateTree).toHaveBeenCalledWith(ptys[0]?.pid)
    expect(ptys.every((pty) => pty.killed)).toBe(true)
  })
})

import { describe, expect, it, vi } from 'vitest'
import { createServersStore, isServerUp, restartServer, stopServer, viewOf } from './servers'

describe('servers store', () => {
  it('follows a run from start to exit', () => {
    const store = createServersStore()
    const run = store.getState().begin('p1')
    expect(store.getState().servers.p1?.status).toBe('starting')
    store.getState().started('p1', run, 'pty-9')
    expect(store.getState().servers.p1).toMatchObject({ status: 'running', ptyId: 'pty-9' })
    store.getState().exited('p1', run, 0)
    expect(store.getState().servers.p1).toMatchObject({ status: 'stopped', exitCode: 0 })
    expect(isServerUp(store.getState().servers.p1)).toBe(false)
  })

  it('finds the address in output that arrives in pieces', () => {
    const store = createServersStore()
    const run = store.getState().begin('p1')
    store.getState().output('p1', run, '  ➜  Local:   http://local')
    expect(store.getState().servers.p1?.url).toBeNull()
    store.getState().output('p1', run, 'host:5173/\r\n')
    expect(store.getState().servers.p1?.url).toBe('http://localhost:5173/')
    store.getState().output('p1', run, 'Local: http://localhost:9999/\n')
    expect(store.getState().servers.p1?.url).toBe('http://localhost:5173/')
  })

  it('ignores news from an older run', () => {
    const store = createServersStore()
    const first = store.getState().begin('p1')
    const second = store.getState().begin('p1')
    store.getState().exited('p1', first, 1)
    expect(store.getState().servers.p1).toMatchObject({ run: second, status: 'starting' })
  })

  it('remembers the view of each project; home only has terminals', () => {
    const store = createServersStore()
    expect(viewOf(store.getState(), 'p1')).toBe('terminal')
    store.getState().setView('p1', 'split')
    expect(viewOf(store.getState(), 'p1')).toBe('split')
    expect(viewOf(store.getState(), null)).toBe('terminal')
    store.getState().forget('p1')
    expect(viewOf(store.getState(), 'p1')).toBe('terminal')
  })

  it('waits for the stop before starting again', async () => {
    const store = createServersStore()
    const run = store.getState().begin('p1')
    store.getState().started('p1', run, 'pty-1')
    const order: string[] = []
    const api = {
      stop: vi.fn(() => {
        order.push('stop')
        store.getState().exited('p1', run, 130)
        return Promise.resolve()
      })
    }
    await restartServer(store, api, 'p1')
    order.push(`run ${String(store.getState().servers.p1?.run)}`)
    expect(order).toEqual(['stop', 'run 2'])
    expect(api.stop).toHaveBeenCalledWith('pty-1')
  })

  it('does nothing when stopping a server that is down', async () => {
    const store = createServersStore()
    const api = { stop: vi.fn(() => Promise.resolve()) }
    await stopServer(store, api, 'p1')
    expect(api.stop).not.toHaveBeenCalled()
  })
})

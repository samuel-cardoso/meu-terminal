import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FilesSnapshot } from '@shared/files'
import { FilesWatcher, foldersOf, isIgnoredChange, type WatchFn } from './files-watcher'

const snapshot = (files: string[], projectId = 'p-demo'): FilesSnapshot => ({
  projectId,
  files,
  changes: [],
  branch: 'main',
  git: true,
  truncated: false
})

describe('isIgnoredChange', () => {
  it('ignores dependencies and git internals, but not the index or HEAD', () => {
    expect(isIgnoredChange('node_modules/pkg/index.js')).toBe(true)
    expect(isIgnoredChange('web/node_modules/x')).toBe(true)
    expect(isIgnoredChange('.git/objects/ab/cdef')).toBe(true)
    expect(isIgnoredChange('.git/index.lock')).toBe(true)
    expect(isIgnoredChange('.git/index')).toBe(false)
    expect(isIgnoredChange('.git/HEAD')).toBe(false)
    expect(isIgnoredChange('src/app.ts')).toBe(false)
    expect(isIgnoredChange(null)).toBe(false)
  })
})

describe('foldersOf', () => {
  it('lists every folder that holds a file', () => {
    expect(foldersOf(['a.ts', 'src/b.ts', 'src/lib/c.ts', 'docs/d.md'])).toEqual([
      '',
      'docs',
      'src',
      'src/lib'
    ])
  })
})

describe('FilesWatcher', () => {
  let emit: (relative: string | null) => void
  let handles: { sync: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }[]
  let watch: WatchFn

  beforeEach(() => {
    vi.useFakeTimers()
    handles = []
    emit = () => undefined
    watch = (_root, onChange) => {
      emit = onChange
      const handle = { sync: vi.fn(), close: vi.fn() }
      handles.push(handle)
      return handle
    }
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reads once per burst of changes and sends only real differences', async () => {
    let files = ['a.ts']
    const read = vi.fn(() => Promise.resolve(snapshot(files)))
    const send = vi.fn()
    const watcher = new FilesWatcher({ read, watch, send, delayMs: 100 })

    expect(await watcher.open(1, 'p-demo', '/work/demo')).toEqual(snapshot(['a.ts']))
    expect(handles[0]?.sync).toHaveBeenCalledWith([''])

    files = ['a.ts', 'src/b.ts']
    emit('src/b.ts')
    emit('src/b.ts')
    emit('node_modules/x.js')
    await vi.advanceTimersByTimeAsync(150)
    expect(read).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledWith(1, snapshot(['a.ts', 'src/b.ts']))
    expect(handles[0]?.sync).toHaveBeenLastCalledWith(['', 'src'])

    // A change that leaves the list as it was sends nothing.
    emit('a.ts')
    await vi.advanceTimersByTimeAsync(150)
    expect(read).toHaveBeenCalledTimes(3)
    expect(send).toHaveBeenCalledTimes(1)

    // Ignored paths never trigger a read.
    emit('.git/objects/12/3456')
    await vi.advanceTimersByTimeAsync(150)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('says which paths changed, even when the list looks the same', async () => {
    const read = vi.fn(() => Promise.resolve(snapshot(['a.ts'])))
    const touched = vi.fn()
    const watcher = new FilesWatcher({ read, watch, send: vi.fn(), touched, delayMs: 100 })
    await watcher.open(1, 'p-demo', '/work/demo')

    emit('src\\b.ts')
    emit('a.ts')
    emit('node_modules/x.js')
    await vi.advanceTimersByTimeAsync(150)
    expect(touched).toHaveBeenCalledWith(1, { projectId: 'p-demo', paths: ['a.ts', 'src/b.ts'] })

    // The system didn't name the file: anything may have changed.
    emit(null)
    await vi.advanceTimersByTimeAsync(150)
    expect(touched).toHaveBeenLastCalledWith(1, { projectId: 'p-demo', paths: null })
    expect(touched).toHaveBeenCalledTimes(2)
  })

  it('stops watching when the last reader closes or the window goes away', async () => {
    const read = vi.fn(() => Promise.resolve(snapshot(['a.ts'])))
    const watcher = new FilesWatcher({ read, watch, send: vi.fn(), delayMs: 100 })
    await watcher.open(1, 'p-demo', '/work/demo')
    await watcher.open(1, 'p-demo', '/work/demo')
    watcher.close(1, 'p-demo')
    expect(handles[0]?.close).not.toHaveBeenCalled()
    watcher.close(1, 'p-demo')
    expect(handles[0]?.close).toHaveBeenCalled()
    expect(watcher.size).toBe(0)

    await watcher.open(2, 'p-demo', '/work/demo')
    await watcher.open(2, 'p-other', '/work/other')
    watcher.closeOwnedBy(2)
    expect(watcher.size).toBe(0)
    expect(handles.every((handle) => handle.close.mock.calls.length === 1)).toBe(true)
  })

  it('sends nothing after closing, even if a read was under way', async () => {
    let finish: (value: FilesSnapshot) => void = () => undefined
    const read = vi
      .fn<() => Promise<FilesSnapshot>>()
      .mockResolvedValueOnce(snapshot(['a.ts']))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve
          })
      )
    const send = vi.fn()
    const watcher = new FilesWatcher({ read, watch, send, delayMs: 100 })
    await watcher.open(1, 'p-demo', '/work/demo')
    emit('b.ts')
    await vi.advanceTimersByTimeAsync(150)
    watcher.close(1, 'p-demo')
    finish(snapshot(['a.ts', 'b.ts']))
    await vi.advanceTimersByTimeAsync(0)
    expect(send).not.toHaveBeenCalled()
  })
})

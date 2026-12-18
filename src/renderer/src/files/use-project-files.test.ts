import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FilesSnapshot } from '@shared/files'
import type { MeuTerminalApi } from '@shared/ipc'
import { createFilesStore } from '@renderer/state/files'
import { useProjectFiles } from './use-project-files'

const snapshot = (projectId: string, files: string[]): FilesSnapshot => ({
  projectId,
  files,
  changes: [],
  branch: 'main',
  git: true,
  truncated: false
})

describe('useProjectFiles', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('reads the files, takes updates for its project and closes on change', async () => {
    let push: (value: FilesSnapshot) => void = () => undefined
    const close = vi.fn()
    const api: { files: Pick<MeuTerminalApi['files'], 'open' | 'close' | 'onChanged'> } = {
      files: {
        open: vi.fn((id: string) => Promise.resolve(snapshot(id, ['a.ts']))),
        close,
        onChanged: vi.fn((listener: (value: FilesSnapshot) => void) => {
          push = listener
          return () => undefined
        })
      }
    }
    const store = createFilesStore()
    const start: { id: string | null } = { id: null }
    const { rerender, unmount } = renderHook(
      ({ id }: { id: string | null }) => {
        useProjectFiles(store, id, api)
      },
      { initialProps: start }
    )
    rerender({ id: 'p-aurora' })
    await vi.advanceTimersByTimeAsync(0)
    expect(store.getState().snapshots['p-aurora']?.files).toEqual(['a.ts'])
    push(snapshot('p-aurora', ['a.ts', 'b.ts']))
    push(snapshot('p-other', ['x.ts']))
    expect(store.getState().snapshots['p-aurora']?.files).toEqual(['a.ts', 'b.ts'])
    expect(store.getState().snapshots['p-other']).toBeUndefined()

    rerender({ id: null })
    expect(close).toHaveBeenCalledWith('p-aurora')
    unmount()
  })

  it('tries again while a new project is being saved, then gives up', async () => {
    const open = vi.fn(() => Promise.reject(new Error('Unknown project')))
    const api = { files: { open, close: vi.fn(), onChanged: vi.fn(() => () => undefined) } }
    const store = createFilesStore()
    renderHook(() => {
      useProjectFiles(store, 'p-new', api)
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(open).toHaveBeenCalledTimes(4)
    expect(store.getState().failed['p-new']).toBe(true)
  })
})

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShellFolder } from '@shared/files'
import { useShellFolder } from './use-shell-folder'

const aurora: ShellFolder = { id: 'shell-1', root: '/home/ana/code/aurora-api', name: 'aurora-api' }
const orbit: ShellFolder = { id: 'shell-2', root: '/home/ana/code/orbit-cli', name: 'orbit-cli' }

describe('useShellFolder', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('follows the terminal into a folder and on to the next one', async () => {
    // Where the shell is now; each check reads it.
    let now: ShellFolder | null = null
    const shellFolder = vi.fn((ptyId: string) => {
      expect(ptyId).toBe('pty-1')
      return Promise.resolve(now)
    })
    const api = { files: { shellFolder } }
    const { result } = renderHook(() => useShellFolder('pty-1', true, api, 1000))
    await act(async () => {
      await Promise.resolve()
    })
    expect(result.current).toBeNull()
    now = aurora
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(result.current).toEqual(aurora)
    now = orbit
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(result.current).toEqual(orbit)
  })

  it('asks nothing outside the home folder or without a terminal', async () => {
    const shellFolder = vi.fn(() => Promise.resolve(aurora))
    const api = { files: { shellFolder } }
    const first: { ptyId: string | null; enabled: boolean } = { ptyId: 'pty-1', enabled: false }
    const { result, rerender } = renderHook(
      ({ ptyId, enabled }) => useShellFolder(ptyId, enabled, api, 1000),
      { initialProps: first }
    )
    rerender({ ptyId: null, enabled: true })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(shellFolder).not.toHaveBeenCalled()
    expect(result.current).toBeNull()
  })
})

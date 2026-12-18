import { useEffect } from 'react'
import type { MeuTerminalApi } from '@shared/ipc'
import type { FilesStoreHook } from '@renderer/state/files'

/** A new project reaches the main process with the next save; try again briefly. */
const RETRY_DELAYS_MS = [300, 1000, 3000]

/**
 * Keeps the files of the shown project current while it's shown: reads
 * them once, then takes every update the main process sends.
 */
export function useProjectFiles(
  store: FilesStoreHook,
  projectId: string | null,
  api: { files: Pick<MeuTerminalApi['files'], 'open' | 'close' | 'onChanged'> } = window.meuTerminal
): void {
  useEffect(() => {
    if (projectId === null) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = api.files.onChanged((snapshot) => {
      if (snapshot.projectId === projectId) store.getState().received(snapshot)
    })
    const open = (attempt: number): void => {
      api.files.open(projectId).then(
        (snapshot) => {
          if (alive) store.getState().received(snapshot)
        },
        () => {
          if (!alive) return
          const delay = RETRY_DELAYS_MS[attempt]
          if (delay === undefined) store.getState().fail(projectId)
          else
            timer = setTimeout(() => {
              open(attempt + 1)
            }, delay)
        }
      )
    }
    open(0)
    return () => {
      alive = false
      clearTimeout(timer)
      stop()
      api.files.close(projectId)
    }
  }, [store, projectId, api])
}

import { useEffect, useState } from 'react'
import type { ShellFolder } from '@shared/files'
import type { MeuTerminalApi } from '@shared/ipc'

/** How often the shell's folder is checked, to follow a `cd`. */
export const SHELL_FOLDER_INTERVAL_MS = 1500

/**
 * In the home folder, the folder its terminal is in, so the file panel can
 * show it: checked now and every little while, to follow a `cd`. Null
 * while no terminal is given, and while the shell is in home or above.
 * The last folder stays while a file tab is on screen (no terminal given).
 */
export function useShellFolder(
  ptyId: string | null,
  enabled: boolean,
  api: { files: Pick<MeuTerminalApi['files'], 'shellFolder'> } = window.meuTerminal,
  intervalMs = SHELL_FOLDER_INTERVAL_MS
): ShellFolder | null {
  const [folder, setFolder] = useState<ShellFolder | null>(null)

  useEffect(() => {
    if (!enabled || ptyId === null) return
    let alive = true
    const check = (): void => {
      api.files.shellFolder(ptyId).then(
        (next) => {
          if (!alive) return
          setFolder((current) =>
            current?.id === next?.id && current?.root === next?.root ? current : next
          )
        },
        () => undefined
      )
    }
    check()
    const timer = setInterval(check, intervalMs)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [api, ptyId, enabled, intervalMs])

  return enabled ? folder : null
}

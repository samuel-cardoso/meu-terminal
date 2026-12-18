import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { sessionShape, type SavedSession } from '@shared/session'
import type { CodeStoreHook } from './code'
import type { FilesStoreHook } from './files'
import type { ProjectsStoreHook } from './projects'
import type { ServersStoreHook } from './servers'
import { captureSession, withShellFolders } from './session'
import type { SettingsStoreHook } from './settings'
import type { TerminalsStoreHook } from './terminals'

export interface SessionStores {
  terminals: TerminalsStoreHook
  servers: ServersStoreHook
  files: FilesStoreHook
  code: CodeStoreHook
  settings: SettingsStoreHook
  projects: ProjectsStoreHook
}

/** Not saved yet, saved and unchanged since, changed since, or the last save failed. */
export type SessionStatus = 'none' | 'saved' | 'changed' | 'failed'

export interface SessionControls {
  status: SessionStatus
  /** When the session was last saved, in ms since the epoch. */
  savedAt: number | null
  /** Whether the app opens with the saved session. */
  restore: boolean
  save: () => Promise<void>
  setRestore: (restore: boolean) => Promise<void>
}

/**
 * The saved session and whether things on screen still match it. The
 * comparison leaves out the folder each shell is in, which changes with
 * every `cd`.
 */
export function useSession(stores: SessionStores, initial: SavedSession): SessionControls {
  const [saved, setSaved] = useState(initial)
  const [failed, setFailed] = useState(false)
  const { terminals, servers, files, code, settings, projects } = stores

  const capture = useCallback(() => {
    const { activeId, projects: list } = projects.getState()
    const { sidebarOpen, filesOpen } = settings.getState().settings
    return captureSession({
      terminals: terminals.getState(),
      servers: servers.getState(),
      files: files.getState(),
      code: code.getState(),
      activeProjectId: activeId,
      projectIds: list.map((project) => project.id),
      panels: { sidebar: sidebarOpen, files: filesOpen }
    })
  }, [terminals, servers, files, code, settings, projects])

  const subscribe = useCallback(
    (onChange: () => void) => {
      const stops = [terminals, servers, files, code, settings, projects].map((store) =>
        store.subscribe(onChange)
      )
      return () => {
        for (const stop of stops) stop()
      }
    },
    [terminals, servers, files, code, settings, projects]
  )
  const shape = useSyncExternalStore(subscribe, () => sessionShape(capture()))
  const savedShape = useMemo(
    () => (saved.session ? sessionShape(saved.session) : null),
    [saved.session]
  )

  const save = useCallback(async () => {
    const api = window.meuTerminal
    try {
      const session = await withShellFolders(capture(), terminals.getState(), (ptyId) =>
        api.terminal.cwd(ptyId)
      )
      setSaved(await api.session.save(session))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [capture, terminals])

  const setRestore = useCallback(async (restore: boolean) => {
    // The box ticks at once; the main process keeps the choice.
    setSaved((current) => ({ ...current, restore }))
    try {
      setSaved(await window.meuTerminal.session.setRestore(restore))
    } catch {
      setSaved((current) => ({ ...current, restore: !restore }))
    }
  }, [])

  const status: SessionStatus = failed
    ? 'failed'
    : savedShape === null
      ? 'none'
      : savedShape === shape
        ? 'saved'
        : 'changed'
  return { status, savedAt: saved.savedAt, restore: saved.restore, save, setRestore }
}

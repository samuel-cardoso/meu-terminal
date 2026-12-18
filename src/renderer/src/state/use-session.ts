import { sessionShape, type SavedSession, type Session } from '@shared/session'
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

/** How long the app waits after a change before saving, so a burst of changes makes one write. */
export const SESSION_SAVE_DELAY_MS = 1000

export interface SessionAutoSaveOptions {
  /** The session saved last time, so opening it doesn't count as a change. */
  initial: SavedSession
  save: (session: Session) => Promise<unknown>
  /** The folder a shell is in, by its terminal id. */
  cwdOf: (ptyId: string) => Promise<string | null>
  delayMs?: number
}

export interface SessionAutoSave {
  /**
   * Saves right away, with the folder each shell is in now, and waits for
   * the write. Used before the window closes.
   */
  flush: () => Promise<void>
  stop: () => void
}

/** The session as things are on screen now; shells' folders are left out. */
export function captureFrom(stores: SessionStores): Session {
  const { terminals, servers, files, code, settings, projects } = stores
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
}

/**
 * Keeps the session saved without anyone asking: a short while after the
 * tabs, views, open folders or panels change, and again before the window
 * closes. Where a shell happens to be doesn't count as a change, since it
 * moves with every `cd`; it's written along with every save, and the save
 * on closing catches the latest.
 */
export function autoSaveSession(
  stores: SessionStores,
  { initial, save, cwdOf, delayMs = SESSION_SAVE_DELAY_MS }: SessionAutoSaveOptions
): SessionAutoSave {
  let savedShape = initial.session ? sessionShape(initial.session) : null
  let timer: ReturnType<typeof setTimeout> | undefined
  let queue: Promise<void> = Promise.resolve()
  let stopped = false
  // The last folder read for each shell, for when it can't be read any more
  // (the shell already ended): better its last known place than home.
  const lastCwd = new Map<string, string>()
  const cwdOrLast = async (ptyId: string): Promise<string | null> => {
    const cwd = await cwdOf(ptyId).catch(() => null)
    if (cwd !== null) lastCwd.set(ptyId, cwd)
    return cwd ?? lastCwd.get(ptyId) ?? null
  }

  const write = (): Promise<void> => {
    clearTimeout(timer)
    timer = undefined
    // One save at a time, in order, so an older session never lands last.
    queue = queue.then(async () => {
      try {
        const session = await withShellFolders(
          captureFrom(stores),
          stores.terminals.getState(),
          cwdOrLast
        )
        await save(session)
        savedShape = sessionShape(session)
      } catch (error) {
        console.error('Could not save the session', error)
      }
    })
    return queue
  }

  const onChange = (): void => {
    if (stopped) return
    if (sessionShape(captureFrom(stores)) === savedShape) {
      // Changed and changed back before the save: nothing to write.
      clearTimeout(timer)
      timer = undefined
      return
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      void write()
    }, delayMs)
  }

  const { terminals, servers, files, code, settings, projects } = stores
  const unsubscribes = [terminals, servers, files, code, settings, projects].map((store) =>
    store.subscribe(onChange)
  )

  return {
    flush: () => (stopped ? queue : write()),
    stop: () => {
      stopped = true
      clearTimeout(timer)
      for (const unsubscribe of unsubscribes) unsubscribe()
    }
  }
}

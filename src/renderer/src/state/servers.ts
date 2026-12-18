import { create } from 'zustand'
import { findServerUrl } from '@shared/server'

export type ServerStatus = 'starting' | 'running' | 'stopping' | 'stopped' | 'failed'

export interface ServerRun {
  /** Goes up on every start, so output from an older run is ignored. */
  run: number
  status: ServerStatus
  /** The terminal process running it, once started. */
  ptyId: string | null
  /** The address the server printed, e.g. http://localhost:5173/. */
  url: string | null
  exitCode: number | null
  /** Recent output, kept until the address shows up. */
  tail: string
}

/**
 * What a project shows: its terminals, its server, both, or the agents
 * running in its terminals.
 */
export type ProjectView = 'terminal' | 'server' | 'split' | 'agents'

export interface ServersState {
  /** Every project's server, by project id. Missing means never started. */
  servers: Record<string, ServerRun>
  views: Record<string, ProjectView>
  /** Starts a new run: the view mounts a fresh terminal for it. */
  begin: (projectId: string) => number
  started: (projectId: string, run: number, ptyId: string) => void
  output: (projectId: string, run: number, data: string) => void
  stopping: (projectId: string) => void
  exited: (projectId: string, run: number, exitCode: number) => void
  failed: (projectId: string, run: number) => void
  /** Forgets a project's server, e.g. when the project is removed. */
  forget: (projectId: string) => void
  setView: (projectId: string, view: ProjectView) => void
}

const TAIL_LIMIT = 8192

/** A server counts as up while starting, running or on its way down. */
export const isServerUp = (server: ServerRun | undefined): boolean =>
  server !== undefined && ['starting', 'running', 'stopping'].includes(server.status)

export const viewOf = (
  state: Pick<ServersState, 'views'>,
  projectId: string | null
): ProjectView => (projectId === null ? 'terminal' : (state.views[projectId] ?? 'terminal'))

export const createServersStore = () =>
  create<ServersState>()((set, get) => {
    /** Changes one project's run, if it's still the run the caller knows. */
    const update = (
      projectId: string,
      run: number | null,
      change: (server: ServerRun) => Partial<ServerRun>
    ): void => {
      set(({ servers }) => {
        const server = servers[projectId]
        if (!server || (run !== null && server.run !== run)) return {}
        return { servers: { ...servers, [projectId]: { ...server, ...change(server) } } }
      })
    }

    return {
      servers: {},
      views: {},

      begin(projectId) {
        const run = (get().servers[projectId]?.run ?? 0) + 1
        set(({ servers }) => ({
          servers: {
            ...servers,
            [projectId]: {
              run,
              status: 'starting',
              ptyId: null,
              url: null,
              exitCode: null,
              tail: ''
            }
          }
        }))
        return run
      },

      started(projectId, run, ptyId) {
        update(projectId, run, () => ({ status: 'running', ptyId }))
      },

      output(projectId, run, data) {
        update(projectId, run, (server) => {
          if (server.url) return {}
          const tail = (server.tail + data).slice(-TAIL_LIMIT)
          const url = findServerUrl(tail)
          return url ? { url, tail: '' } : { tail }
        })
      },

      stopping(projectId) {
        update(projectId, null, (server) => (isServerUp(server) ? { status: 'stopping' } : {}))
      },

      exited(projectId, run, exitCode) {
        update(projectId, run, () => ({ status: 'stopped', ptyId: null, url: null, exitCode }))
      },

      failed(projectId, run) {
        update(projectId, run, () => ({ status: 'failed', ptyId: null }))
      },

      forget(projectId) {
        set(({ servers, views }) => ({
          servers: Object.fromEntries(Object.entries(servers).filter(([id]) => id !== projectId)),
          views: Object.fromEntries(Object.entries(views).filter(([id]) => id !== projectId))
        }))
      },

      setView(projectId, view) {
        set(({ views }) => ({ views: { ...views, [projectId]: view } }))
      }
    }
  })

export type ServersStoreHook = ReturnType<typeof createServersStore>

export interface ServerApi {
  stop: (id: string) => Promise<void>
}

/** Stops a project's server and waits until it and its children are gone. */
export async function stopServer(
  store: ServersStoreHook,
  api: ServerApi,
  projectId: string
): Promise<void> {
  const server = store.getState().servers[projectId]
  if (!server || !isServerUp(server)) return
  store.getState().stopping(projectId)
  if (server.ptyId) await api.stop(server.ptyId)
}

/**
 * Stops the server if it's up, then starts a new run. Waiting for the stop
 * means the new run never finds the old one still holding the port.
 */
export async function restartServer(
  store: ServersStoreHook,
  api: ServerApi,
  projectId: string
): Promise<void> {
  await stopServer(store, api, projectId)
  store.getState().begin(projectId)
}

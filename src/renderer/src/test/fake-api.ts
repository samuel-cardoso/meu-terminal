import { vi } from 'vitest'
import type { AgentsSnapshot } from '@shared/agents'
import type { FileContent, FilesSnapshot, FileWriteResult } from '@shared/files'
import type { MeuTerminalApi, PickedFolder } from '@shared/ipc'
import { EMPTY_PROJECTS, type ProjectsState } from '@shared/projects'
import { EMPTY_SAVED_SESSION, type Session } from '@shared/session'
import { DEFAULT_SETTINGS, type Settings, type SettingsPatch } from '@shared/settings'
import { NO_UPDATE, type UpdateState } from '@shared/update'
import { EMPTY_USAGE, type UsageLinkResult, type UsageSnapshot } from '@shared/usage'

/** Installs a fake `window.meuTerminal` for component tests. */
export function installFakeApi(
  overrides: {
    update?: (patch: SettingsPatch) => Promise<Settings>
    projects?: ProjectsState
    pickFolder?: () => Promise<PickedFolder | null>
    suggest?: string | null
    files?: FilesSnapshot
    /** What every file reads as in the editor. */
    fileText?: string
    /** Every file's last committed text. */
    original?: string
    /** Agents to report as soon as the view subscribes. */
    agents?: AgentsSnapshot
    /** Model and plan limits to report. */
    usage?: UsageSnapshot
    /** The updater's state to report. */
    updateState?: UpdateState
  } = {}
): MeuTerminalApi & {
  emitAgents: (snapshot: AgentsSnapshot) => void
  emitUsage: (snapshot: UsageSnapshot) => void
  emitUpdate: (state: UpdateState) => void
} {
  const agentListeners = new Set<(snapshot: AgentsSnapshot) => void>()
  const usageListeners = new Set<(snapshot: UsageSnapshot) => void>()
  const updateListeners = new Set<(state: UpdateState) => void>()
  const api: MeuTerminalApi = {
    platform: 'darwin',
    settings: {
      get: () => Promise.resolve(DEFAULT_SETTINGS),
      update:
        overrides.update ??
        vi.fn((patch: SettingsPatch) => Promise.resolve({ ...DEFAULT_SETTINGS, ...patch }))
    },
    terminal: {
      create: vi.fn(() => Promise.resolve({ id: 'pty-1', shell: '/bin/zsh' })),
      write: vi.fn(),
      resize: vi.fn(),
      kill: vi.fn(),
      cwd: vi.fn(() => Promise.resolve(null)),
      onData: vi.fn(() => () => undefined),
      onExit: vi.fn(() => () => undefined)
    },
    projects: {
      get: vi.fn(() =>
        Promise.resolve({ state: overrides.projects ?? EMPTY_PROJECTS, homeDir: '/Users/ana' })
      ),
      save: vi.fn((state: ProjectsState) => Promise.resolve(state)),
      pickFolder: overrides.pickFolder ?? vi.fn(() => Promise.resolve(null))
    },
    server: {
      suggest: vi.fn(() => Promise.resolve(overrides.suggest ?? null)),
      start: vi.fn(() => Promise.resolve({ id: 'server-1', shell: '/bin/zsh' })),
      stop: vi.fn(() => Promise.resolve())
    },
    files: {
      shellFolder: vi.fn(() => Promise.resolve(null)),
      open: vi.fn((projectId: string) =>
        overrides.files
          ? Promise.resolve({ ...overrides.files, projectId })
          : Promise.reject(new Error('No files in this test'))
      ),
      close: vi.fn(),
      onChanged: vi.fn(() => () => undefined),
      onTouched: vi.fn(() => () => undefined),
      read: vi.fn(() =>
        Promise.resolve<FileContent>(
          overrides.fileText === undefined
            ? { kind: 'missing' }
            : { kind: 'text', content: overrides.fileText, mtimeMs: 1 }
        )
      ),
      write: vi.fn(() => Promise.resolve<FileWriteResult>({ ok: true, mtimeMs: 2 })),
      original: vi.fn(() => Promise.resolve(overrides.original ?? null))
    },
    agents: {
      onChanged: vi.fn((listener: (snapshot: AgentsSnapshot) => void) => {
        agentListeners.add(listener)
        if (overrides.agents) listener(overrides.agents)
        return () => {
          agentListeners.delete(listener)
        }
      }),
      answer: vi.fn(() => Promise.resolve(true))
    },
    session: {
      get: vi.fn(() => Promise.resolve({ ...EMPTY_SAVED_SESSION })),
      save: vi.fn((session: Session) => Promise.resolve({ savedAt: 1_700_000_000_000, session }))
    },
    usage: {
      get: vi.fn(() => Promise.resolve(overrides.usage ?? { ...EMPTY_USAGE })),
      onChanged: vi.fn((listener: (snapshot: UsageSnapshot) => void) => {
        usageListeners.add(listener)
        return () => {
          usageListeners.delete(listener)
        }
      }),
      linkClaude: vi.fn(() => Promise.resolve<UsageLinkResult>('linked')),
      unlinkClaude: vi.fn(() => Promise.resolve<UsageLinkResult>('unlinked'))
    },
    update: {
      get: vi.fn(() => Promise.resolve(overrides.updateState ?? NO_UPDATE)),
      onChanged: vi.fn((listener: (state: UpdateState) => void) => {
        updateListeners.add(listener)
        return () => {
          updateListeners.delete(listener)
        }
      }),
      download: vi.fn(() => Promise.resolve()),
      restart: vi.fn(() => Promise.resolve()),
      openPage: vi.fn(() => Promise.resolve())
    },
    openExternal: vi.fn(() => Promise.resolve()),
    clipboard: { image: vi.fn(() => Promise.resolve(null)) },
    onCommand: vi.fn(() => () => undefined),
    onFlush: vi.fn(() => () => undefined)
  }
  Object.defineProperty(window, 'meuTerminal', { value: api, configurable: true })
  return Object.assign(api, {
    emitAgents: (snapshot: AgentsSnapshot) => {
      for (const listener of agentListeners) listener(snapshot)
    },
    emitUsage: (snapshot: UsageSnapshot) => {
      for (const listener of usageListeners) listener(snapshot)
    },
    emitUpdate: (state: UpdateState) => {
      for (const listener of updateListeners) listener(state)
    }
  })
}

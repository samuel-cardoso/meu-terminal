import { create } from 'zustand'
import { baseName } from '@shared/files'

/** The project a tab belongs to; null is the home folder. */
export type ProjectRef = string | null

/** A tab holds a shell or a file of the project. */
export type TabKind = 'terminal' | 'file'

export interface TerminalTab {
  /** Local key; the shell process gets its own id from the main process. */
  key: string
  title: string
  projectId: ProjectRef
  kind: TabKind
  /** For file tabs, the file's path relative to the project folder; otherwise null. */
  path: string | null
  /** For terminal tabs, the shell process once it started; otherwise null. */
  ptyId: string | null
  /**
   * For terminal tabs brought back from a saved session, the folder the
   * shell was in; null starts it in the project folder.
   */
  cwd: string | null
  /**
   * For file tabs in the home folder, the id of the shell folder the file
   * is in (see `files.shellFolder`); a project's file tabs leave it out.
   */
  filesId?: string
}

/** A tab to bring back from a saved session. */
export type RestoredTab = { kind: 'terminal'; cwd: string | null } | { kind: 'file'; path: string }

export interface TerminalsState {
  /** Every open tab, in every project. Each keeps its shell while hidden. */
  tabs: TerminalTab[]
  /** The project on screen. */
  projectId: ProjectRef
  /** The selected tab of each project, by {@link projectKey}. */
  activeByProject: Record<string, string>
  /** Projects shown or restored at least once, by {@link projectKey}. */
  opened: Record<string, true>
  /**
   * Shows a project's tabs. The first time, it opens a tab if it has none;
   * after you close them all, it stays empty with its New terminal button.
   */
  showProject: (projectId: ProjectRef) => void
  newTab: () => string
  /**
   * Shows a file of the project on screen in a tab: the one it already has,
   * or a new one at the end.
   */
  openFile: (path: string, filesId?: string) => string
  closeTab: (key: string) => void
  closeActive: () => void
  /** Closes every tab of a project, e.g. when it leaves the list. */
  closeProject: (projectId: ProjectRef) => void
  select: (key: string) => void
  /** ⌘1…⌘9. ⌘9 always goes to the last tab, like browsers do. */
  selectIndex: (position: number) => void
  next: () => void
  previous: () => void
  setTitle: (key: string, title: string) => void
  /** Notes the shell process a terminal tab runs, once it started. */
  setPty: (key: string, ptyId: string) => void
  /**
   * Moves a tab, with its running shell, to another project, where it
   * becomes the selected tab; the project it left selects its last tab.
   */
  moveTab: (key: string, projectId: ProjectRef) => void
  /**
   * Opens a project's tabs from a saved session, after any it already has,
   * and selects one. Returns the new tabs' keys, in order.
   */
  restore: (projectId: ProjectRef, tabs: readonly RestoredTab[], active: number) => string[]
}

const HOME_KEY = '~home'

/** A string key for a project, usable in records. */
export const projectKey = (projectId: ProjectRef): string => projectId ?? HOME_KEY

/** The tabs of one project, in order. */
export const tabsOf = (state: Pick<TerminalsState, 'tabs'>, projectId: ProjectRef): TerminalTab[] =>
  state.tabs.filter((tab) => tab.projectId === projectId)

/** The shells of one project, without its file tabs. */
export const terminalsOf = (
  state: Pick<TerminalsState, 'tabs'>,
  projectId: ProjectRef
): TerminalTab[] => tabsOf(state, projectId).filter((tab) => tab.kind === 'terminal')

/** The selected tab of the project on screen, if it has any. */
export const activeKeyOf = (
  state: Pick<TerminalsState, 'activeByProject' | 'projectId'>
): string | null => state.activeByProject[projectKey(state.projectId)] ?? null

let counter = 0
const nextKey = (): string => `tab-${String(++counter)}`

export interface TerminalsOptions {
  defaultTitle?: string
}

export const createTerminalsStore = ({ defaultTitle = 'shell' }: TerminalsOptions = {}) =>
  create<TerminalsState>()((set, get) => {
    const setActive = (projectId: ProjectRef, key: string | null): void => {
      set(({ activeByProject }) => {
        const id = projectKey(projectId)
        const next = Object.fromEntries(
          Object.entries(activeByProject).filter(([candidate]) => candidate !== id)
        )
        if (key) next[id] = key
        return { activeByProject: next }
      })
    }

    const step = (delta: number): void => {
      const state = get()
      const tabs = tabsOf(state, state.projectId)
      if (tabs.length === 0) return
      const index = tabs.findIndex((tab) => tab.key === activeKeyOf(state))
      const target = tabs[(index + delta + tabs.length) % tabs.length]
      if (target) setActive(state.projectId, target.key)
    }

    return {
      tabs: [],
      projectId: null,
      activeByProject: {},
      opened: {},

      showProject(projectId) {
        const first = !get().opened[projectKey(projectId)]
        set(({ opened }) => ({ projectId, opened: { ...opened, [projectKey(projectId)]: true } }))
        if (first && tabsOf(get(), projectId).length === 0) get().newTab()
      },

      newTab() {
        const key = nextKey()
        const { projectId } = get()
        set(({ tabs }) => ({
          tabs: [
            ...tabs,
            {
              key,
              title: defaultTitle,
              projectId,
              kind: 'terminal',
              path: null,
              ptyId: null,
              cwd: null
            }
          ]
        }))
        setActive(projectId, key)
        return key
      },

      openFile(path, filesId) {
        const { projectId, tabs } = get()
        const open = tabs.find(
          (tab) =>
            tab.kind === 'file' &&
            tab.projectId === projectId &&
            tab.path === path &&
            tab.filesId === filesId
        )
        if (open) {
          setActive(projectId, open.key)
          return open.key
        }
        const key = nextKey()
        set({
          tabs: [
            ...tabs,
            {
              key,
              title: baseName(path),
              projectId,
              kind: 'file',
              path,
              ptyId: null,
              cwd: null,
              ...(filesId === undefined ? {} : { filesId })
            }
          ]
        })
        setActive(projectId, key)
        return key
      },

      closeTab(key) {
        const state = get()
        const tab = state.tabs.find((candidate) => candidate.key === key)
        if (!tab) return
        const siblings = tabsOf(state, tab.projectId)
        const index = siblings.findIndex((candidate) => candidate.key === key)
        set({ tabs: state.tabs.filter((candidate) => candidate.key !== key) })
        if (state.activeByProject[projectKey(tab.projectId)] === key) {
          const remaining = siblings.filter((candidate) => candidate.key !== key)
          // Focus the tab to the right, or the left one when closing the last.
          setActive(tab.projectId, (remaining[index] ?? remaining[index - 1])?.key ?? null)
        }
      },

      closeActive() {
        const key = activeKeyOf(get())
        if (key) get().closeTab(key)
      },

      closeProject(projectId) {
        set(({ tabs }) => ({ tabs: tabs.filter((tab) => tab.projectId !== projectId) }))
        setActive(projectId, null)
      },

      select(key) {
        const tab = get().tabs.find((candidate) => candidate.key === key)
        if (tab) setActive(tab.projectId, key)
      },

      selectIndex(position) {
        const state = get()
        const tabs = tabsOf(state, state.projectId)
        const target = position >= 9 ? tabs.at(-1) : tabs[position - 1]
        if (target) setActive(state.projectId, target.key)
      },

      next() {
        step(1)
      },

      previous() {
        step(-1)
      },

      setTitle(key, title) {
        const clean = title.trim()
        if (!clean) return
        set(({ tabs }) => ({
          tabs: tabs.map((tab) =>
            tab.key === key && tab.kind === 'terminal' ? { ...tab, title: clean } : tab
          )
        }))
      },

      restore(projectId, restored, active) {
        const added: TerminalTab[] = restored.map((tab) => {
          const key = nextKey()
          return tab.kind === 'file'
            ? {
                key,
                title: baseName(tab.path),
                projectId,
                kind: 'file',
                path: tab.path,
                ptyId: null,
                cwd: null
              }
            : {
                key,
                title: defaultTitle,
                projectId,
                kind: 'terminal',
                path: null,
                ptyId: null,
                cwd: tab.cwd
              }
        })
        set(({ tabs, opened }) => ({
          tabs: [...tabs, ...added],
          opened: { ...opened, [projectKey(projectId)]: true }
        }))
        const selected = added[active] ?? added[0]
        if (selected) setActive(projectId, selected.key)
        return added.map((tab) => tab.key)
      },

      moveTab(key, projectId) {
        const tab = get().tabs.find((candidate) => candidate.key === key)
        if (!tab || tab.projectId === projectId) return
        const from = tab.projectId
        const wasActive = get().activeByProject[projectKey(from)] === key
        set(({ tabs, opened }) => ({
          tabs: [...tabs.filter((candidate) => candidate.key !== key), { ...tab, projectId }],
          opened: { ...opened, [projectKey(projectId)]: true }
        }))
        setActive(projectId, key)
        if (wasActive) setActive(from, tabsOf(get(), from).at(-1)?.key ?? null)
      },

      setPty(key, ptyId) {
        set(({ tabs }) => ({
          tabs: tabs.map((tab) =>
            tab.key === key && tab.kind === 'terminal' ? { ...tab, ptyId } : tab
          )
        }))
      }
    }
  })

export type TerminalsStoreHook = ReturnType<typeof createTerminalsStore>

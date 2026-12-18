import { create } from 'zustand'
import type { FilesSnapshot } from '@shared/files'
import type { FilesMode } from '@renderer/files/tree'

/** How one project's file panel is set up: kept while the app runs. */
export interface FilesView {
  mode: FilesMode
  query: string
  expanded: string[]
  selected: string | null
}

export const DEFAULT_FILES_VIEW: Readonly<FilesView> = Object.freeze({
  mode: 'all',
  query: '',
  expanded: [],
  selected: null
})

export interface FilesState {
  snapshots: Record<string, FilesSnapshot>
  /** Projects whose files could not be read (folder missing, for one). */
  failed: Record<string, boolean>
  views: Record<string, FilesView>
  received: (snapshot: FilesSnapshot) => void
  fail: (projectId: string) => void
  setMode: (projectId: string, mode: FilesMode) => void
  toggleChangedOnly: (projectId: string) => void
  setQuery: (projectId: string, query: string) => void
  toggleFolder: (projectId: string, path: string) => void
  setFolderOpen: (projectId: string, path: string, open: boolean) => void
  setExpanded: (projectId: string, paths: string[]) => void
  select: (projectId: string, path: string | null) => void
  /** Selects a file and opens the folders it sits in. */
  reveal: (projectId: string, path: string) => void
  forget: (projectId: string) => void
}

export function viewOfFiles(state: Pick<FilesState, 'views'>, projectId: string | null): FilesView {
  return (projectId !== null ? state.views[projectId] : undefined) ?? DEFAULT_FILES_VIEW
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([entry]) => entry !== key))
}

export const createFilesStore = () =>
  create<FilesState>()((set) => {
    const patchView = (
      projectId: string,
      change: (view: FilesView) => Partial<FilesView>
    ): void => {
      set((state) => {
        const view = viewOfFiles(state, projectId)
        return { views: { ...state.views, [projectId]: { ...view, ...change(view) } } }
      })
    }
    return {
      snapshots: {},
      failed: {},
      views: {},
      received(snapshot) {
        set((state) => ({
          snapshots: { ...state.snapshots, [snapshot.projectId]: snapshot },
          failed: { ...state.failed, [snapshot.projectId]: false }
        }))
      },
      fail(projectId) {
        set((state) => ({ failed: { ...state.failed, [projectId]: true } }))
      },
      setMode(projectId, mode) {
        patchView(projectId, () => ({ mode }))
      },
      toggleChangedOnly(projectId) {
        patchView(projectId, (view) => ({ mode: view.mode === 'changed' ? 'all' : 'changed' }))
      },
      setQuery(projectId, query) {
        patchView(projectId, () => ({ query }))
      },
      toggleFolder(projectId, path) {
        patchView(projectId, (view) => ({
          expanded: view.expanded.includes(path)
            ? view.expanded.filter((entry) => entry !== path)
            : [...view.expanded, path]
        }))
      },
      setFolderOpen(projectId, path, open) {
        patchView(projectId, (view) => {
          const has = view.expanded.includes(path)
          if (has === open) return {}
          return {
            expanded: open
              ? [...view.expanded, path]
              : view.expanded.filter((entry) => entry !== path)
          }
        })
      },
      setExpanded(projectId, paths) {
        patchView(projectId, () => ({ expanded: paths }))
      },
      select(projectId, path) {
        patchView(projectId, () => ({ selected: path }))
      },
      reveal(projectId, path) {
        patchView(projectId, (view) => {
          const parts = path.split('/').slice(0, -1)
          const parents = parts.map((_, index) => parts.slice(0, index + 1).join('/'))
          return {
            selected: path,
            expanded: [
              ...view.expanded,
              ...parents.filter((parent) => !view.expanded.includes(parent))
            ]
          }
        })
      },
      forget(projectId) {
        set((state) => ({
          snapshots: without(state.snapshots, projectId),
          views: without(state.views, projectId),
          failed: without(state.failed, projectId)
        }))
      }
    }
  })

export type FilesStoreHook = ReturnType<typeof createFilesStore>

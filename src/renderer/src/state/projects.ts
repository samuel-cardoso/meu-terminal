import { create } from 'zustand'
import { parseServerCommand } from '@shared/server'
import {
  cleanName,
  PROJECTS_VERSION,
  type Project,
  type ProjectGroup,
  type ProjectsState
} from '@shared/projects'
import { PROJECT_COLORS, type ProjectColor } from '@shared/theme/tokens'

export interface NewProject {
  path: string
  name: string
  color: ProjectColor
  groupId: string | null
}

export interface ProjectPatch {
  name?: string
  color?: ProjectColor
  groupId?: string | null
  /** The dev server command; null (or blank) removes it. */
  serverCommand?: string | null
}

export interface ProjectsStoreState {
  homeDir: string
  projects: Project[]
  groups: ProjectGroup[]
  /** The project on screen; null is the home folder. */
  activeId: string | null
  /** Where ⌃Tab goes back to; undefined until the user switches once. */
  previousId: string | null | undefined
  /** The home folder is off the list; picking it again (⌘K) brings it back. */
  homeHidden: boolean
  addProject: (input: NewProject) => string | null
  updateProject: (id: string, patch: ProjectPatch) => void
  /**
   * Takes a project off the list. When it was on screen, the home folder
   * shows, or the first project if the home folder is off the list too. The
   * last project brings the home folder back, so the list is never empty.
   */
  removeProject: (id: string) => void
  /**
   * Takes the home folder off the list, like any project. Only while there
   * is a project to show instead; it shows the first one if needed.
   */
  hideHome: () => void
  /** Makes a group, or returns the one that already has this name. */
  addGroup: (name: string) => string | null
  toggleGroup: (id: string) => void
  select: (id: string | null) => void
  /** ⌃Tab: back to the project shown before this one. */
  back: () => void
}

/** The part of the state that is saved to disk. */
export function toSaved(
  state: Pick<ProjectsStoreState, 'projects' | 'groups' | 'activeId'> &
    Partial<Pick<ProjectsStoreState, 'homeHidden'>>
): ProjectsState {
  return {
    version: PROJECTS_VERSION,
    projects: state.projects,
    groups: state.groups,
    activeProjectId: state.activeId,
    homeHidden: state.homeHidden === true
  }
}

/** The first color no project uses yet, so new projects tell apart at a glance. */
export function suggestColor(projects: readonly Project[]): ProjectColor {
  const used = new Set(projects.map((project) => project.color))
  const free = PROJECT_COLORS.find((color) => !used.has(color))
  return free ?? PROJECT_COLORS[projects.length % PROJECT_COLORS.length] ?? 'blue'
}

/** Lowercase without accents, so "acao" finds "Ação". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

export function matchesQuery(project: Pick<Project, 'name' | 'path'>, query: string): boolean {
  const needle = normalize(query.trim())
  if (!needle) return true
  return normalize(project.name).includes(needle) || normalize(project.path).includes(needle)
}

const newId = (): string => crypto.randomUUID()

/** Groups that still hold a project; empty groups disappear by themselves. */
const pruneGroups = (groups: ProjectGroup[], projects: Project[]): ProjectGroup[] =>
  groups.filter((group) => projects.some((project) => project.groupId === group.id))

export const createProjectsStore = (initial: ProjectsState, homeDir: string) =>
  create<ProjectsStoreState>()((set, get) => ({
    homeDir,
    projects: initial.projects,
    groups: initial.groups,
    activeId: initial.activeProjectId,
    previousId: undefined,
    homeHidden: initial.homeHidden === true && initial.projects.length > 0,

    addProject({ path, name, color, groupId }) {
      const clean = cleanName(name)
      if (!clean) return null
      const id = newId()
      const known = get().groups.some((group) => group.id === groupId)
      set(({ projects }) => ({
        projects: [...projects, { id, name: clean, path, color, groupId: known ? groupId : null }]
      }))
      return id
    },

    updateProject(id, patch) {
      const name = patch.name === undefined ? undefined : cleanName(patch.name)
      set(({ projects, groups }) => {
        const next = projects.map((project) => {
          if (project.id !== id) return project
          const groupId =
            patch.groupId === undefined
              ? project.groupId
              : groups.some((group) => group.id === patch.groupId)
                ? patch.groupId
                : null
          const updated: Project = {
            ...project,
            name: name ?? project.name,
            color: patch.color ?? project.color,
            groupId
          }
          if (patch.serverCommand === undefined) return updated
          const command = parseServerCommand(patch.serverCommand)
          if (command) return { ...updated, serverCommand: command }
          delete updated.serverCommand
          return updated
        })
        return { projects: next, groups: pruneGroups(groups, next) }
      })
    },

    removeProject(id) {
      const { activeId, previousId } = get()
      set(({ projects, groups, homeHidden }) => {
        const next = projects.filter((project) => project.id !== id)
        return {
          projects: next,
          groups: pruneGroups(groups, next),
          homeHidden: homeHidden && next.length > 0
        }
      })
      if (activeId === id) {
        const { homeHidden, projects } = get()
        set({ activeId: homeHidden ? (projects[0]?.id ?? null) : null, previousId: undefined })
      } else if (previousId === id) {
        set({ previousId: undefined })
      }
    },

    hideHome() {
      const { projects, activeId, previousId } = get()
      const first = projects[0]
      if (!first) return
      set({
        homeHidden: true,
        activeId: activeId ?? first.id,
        previousId: activeId === null || previousId === null ? undefined : previousId
      })
    },

    addGroup(name) {
      const clean = cleanName(name)
      if (!clean) return null
      const existing = get().groups.find((group) => normalize(group.name) === normalize(clean))
      if (existing) return existing.id
      const id = newId()
      set(({ groups }) => ({ groups: [...groups, { id, name: clean, collapsed: false }] }))
      return id
    },

    toggleGroup(id) {
      set(({ groups }) => ({
        groups: groups.map((group) =>
          group.id === id ? { ...group, collapsed: !group.collapsed } : group
        )
      }))
    },

    select(id) {
      const { activeId, projects } = get()
      // Opening the home folder (from ⌘K) puts it back on the list.
      if (id === null) set({ homeHidden: false })
      if (id === activeId) return
      if (id !== null && !projects.some((project) => project.id === id)) return
      set({ activeId: id, previousId: activeId })
    },

    back() {
      const { previousId } = get()
      if (previousId !== undefined) get().select(previousId)
    }
  }))

export type ProjectsStoreHook = ReturnType<typeof createProjectsStore>

/**
 * Saves the list whenever it changes. Changes made in the same tick (like
 * adding a project and opening it) make one write. Saving right away, not
 * after a pause, means quitting just after a change can't lose it.
 */
export function autoSaveProjects(
  store: ProjectsStoreHook,
  save: (state: ProjectsState) => Promise<unknown>
): () => void {
  let pending = false
  let stopped = false
  const unsubscribe = store.subscribe((state, previous) => {
    if (
      pending ||
      (state.projects === previous.projects &&
        state.groups === previous.groups &&
        state.activeId === previous.activeId &&
        state.homeHidden === previous.homeHidden)
    )
      return
    pending = true
    queueMicrotask(() => {
      pending = false
      if (stopped) return
      void save(toSaved(store.getState())).catch((error: unknown) => {
        console.error('Could not save the project list', error)
      })
    })
  })
  return () => {
    stopped = true
    unsubscribe()
  }
}

/**
 * Projects and groups, saved by the main process as projects.json in the
 * app's userData folder. Everything read from disk or sent over IPC goes
 * through {@link parseProjectsState}, which drops anything invalid instead
 * of failing, so a hand-edited file can't crash the app.
 */
import { parseServerCommand } from './server'
import { PROJECT_COLORS, type ProjectColor } from './theme/tokens'

export const PROJECTS_VERSION = 1

export const PROJECT_LIMITS = {
  maxProjects: 500,
  maxGroups: 100,
  maxNameLength: 80,
  maxPathLength: 4096
} as const

export interface Project {
  id: string
  name: string
  /** Absolute path of the project's folder. */
  path: string
  color: ProjectColor
  /** The group it sits in, or null for "no group". */
  groupId: string | null
  /** Starts its dev server, e.g. `npm run dev`. Absent until set. */
  serverCommand?: string
}

export interface ProjectGroup {
  id: string
  name: string
  collapsed: boolean
}

export interface ProjectsState {
  version: typeof PROJECTS_VERSION
  projects: Project[]
  groups: ProjectGroup[]
  /** The selected project; null means the home folder. */
  activeProjectId: string | null
  /**
   * The home folder was taken off the list. Only while the list has a
   * project, so there's always something to open.
   */
  homeHidden?: boolean
}

export const EMPTY_PROJECTS: Readonly<ProjectsState> = Object.freeze({
  version: PROJECTS_VERSION,
  projects: [],
  groups: [],
  activeProjectId: null
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isProjectId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(value)
}

export function isProjectColor(value: unknown): value is ProjectColor {
  return typeof value === 'string' && (PROJECT_COLORS as readonly string[]).includes(value)
}

/** Trims and checks a name; returns null when it's empty or too long. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = value.replace(/\s+/g, ' ').trim()
  return name.length > 0 && name.length <= PROJECT_LIMITS.maxNameLength ? name : null
}

/** An absolute POSIX or Windows path with no NUL characters. */
export function isAbsoluteFolderPath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= PROJECT_LIMITS.maxPathLength &&
    !value.includes('\0') &&
    (value.startsWith('/') || /^[A-Za-z]:[\\/]/.test(value))
  )
}

function parseGroup(input: unknown): ProjectGroup | null {
  if (!isRecord(input) || !isProjectId(input.id)) return null
  const name = cleanName(input.name)
  if (!name) return null
  return { id: input.id, name, collapsed: input.collapsed === true }
}

function parseProject(input: unknown, groupIds: ReadonlySet<string>): Project | null {
  if (!isRecord(input) || !isProjectId(input.id) || !isAbsoluteFolderPath(input.path)) return null
  const name = cleanName(input.name)
  if (!name) return null
  const groupId =
    typeof input.groupId === 'string' && groupIds.has(input.groupId) ? input.groupId : null
  const project: Project = {
    id: input.id,
    name,
    path: input.path,
    color: isProjectColor(input.color) ? input.color : 'blue',
    groupId
  }
  const serverCommand = parseServerCommand(input.serverCommand)
  return serverCommand ? { ...project, serverCommand } : project
}

/** Keeps the first item for each id, up to `max` items. */
function uniqueById<T extends { id: string }>(items: (T | null)[], max: number): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  for (const item of items) {
    if (!item || seen.has(item.id)) continue
    seen.add(item.id)
    result.push(item)
    if (result.length >= max) break
  }
  return result
}

export function parseProjectsState(input: unknown): ProjectsState {
  const source = isRecord(input) ? input : {}
  const rawGroups = Array.isArray(source.groups) ? (source.groups as unknown[]) : []
  const groups = uniqueById(rawGroups.map(parseGroup), PROJECT_LIMITS.maxGroups)
  const groupIds = new Set(groups.map((group) => group.id))
  const rawProjects = Array.isArray(source.projects) ? (source.projects as unknown[]) : []
  const projects = uniqueById(
    rawProjects.map((project) => parseProject(project, groupIds)),
    PROJECT_LIMITS.maxProjects
  )
  const homeHidden = source.homeHidden === true && projects.length > 0
  const activeProjectId = projects.some((project) => project.id === source.activeProjectId)
    ? (source.activeProjectId as string)
    : homeHidden
      ? (projects[0]?.id ?? null)
      : null
  return { version: PROJECTS_VERSION, projects, groups, activeProjectId, homeHidden }
}

/** The last part of a path, used as a new project's name. */
export function folderName(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean)
  return parts.at(-1) ?? path
}

/** Shortens the home folder to `~` for display. */
export function displayPath(path: string, home: string): string {
  if (home && (path === home || path.startsWith(`${home}/`))) return `~${path.slice(home.length)}`
  return path
}

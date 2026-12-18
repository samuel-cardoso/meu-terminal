/**
 * A saved session: each project's tabs, view and open folders, and which
 * panels are open, so the app can open the way you left it.
 */
import { isProjectFilePath } from './files'
import { isAbsoluteFolderPath, isProjectId } from './projects'

export const SESSION_VERSION = 1

export const SESSION_LIMITS = {
  maxProjects: 200,
  maxTabs: 50,
  maxExpanded: 500
} as const

export type SessionView = 'terminal' | 'server' | 'split' | 'agents'
const VIEWS: readonly SessionView[] = ['terminal', 'server', 'split', 'agents']

export type SessionTab =
  | {
      kind: 'terminal'
      /** The folder the shell was in when saved, if known. */
      cwd: string | null
    }
  | {
      kind: 'file'
      /** Relative to the project folder. */
      path: string
      mode: 'code' | 'changes'
    }

export interface SessionProject {
  /** A saved project's id, or null for the home folder. */
  id: string | null
  tabs: SessionTab[]
  /** The selected tab, as an index into `tabs`; -1 when there's none. */
  active: number
  view: SessionView
  files: {
    mode: 'all' | 'changed'
    /** Open folders in the file tree. */
    expanded: string[]
    selected: string | null
  }
}

export interface Session {
  version: typeof SESSION_VERSION
  activeProjectId: string | null
  panels: { sidebar: boolean; files: boolean }
  projects: SessionProject[]
}

/** What's kept on disk: the session itself and whether to open with it. */
export interface SavedSession {
  /** "Open like this": restore the session when the app starts. */
  restore: boolean
  /** When the session was saved, in ms since the epoch; null before the first save. */
  savedAt: number | null
  session: Session | null
}

export const EMPTY_SAVED_SESSION: Readonly<SavedSession> = Object.freeze({
  restore: true,
  savedAt: null,
  session: null
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseTab(input: unknown): SessionTab | null {
  if (!isRecord(input)) return null
  if (input.kind === 'terminal') {
    const cwd = isAbsoluteFolderPath(input.cwd) ? input.cwd : null
    return { kind: 'terminal', cwd }
  }
  if (input.kind === 'file' && isProjectFilePath(input.path)) {
    return { kind: 'file', path: input.path, mode: input.mode === 'changes' ? 'changes' : 'code' }
  }
  return null
}

function parseProject(input: unknown): SessionProject | null {
  if (!isRecord(input)) return null
  const id = input.id === null ? null : isProjectId(input.id) ? input.id : undefined
  if (id === undefined) return null
  const rawTabs = Array.isArray(input.tabs) ? input.tabs.slice(0, SESSION_LIMITS.maxTabs) : []
  // A home folder tab can't be a file: files belong to saved projects.
  const tabs = rawTabs
    .map(parseTab)
    .filter((tab): tab is SessionTab => tab !== null && (id !== null || tab.kind === 'terminal'))
  const active =
    typeof input.active === 'number' &&
    Number.isInteger(input.active) &&
    input.active >= 0 &&
    input.active < tabs.length
      ? input.active
      : tabs.length > 0
        ? 0
        : -1
  const view =
    id !== null && VIEWS.includes(input.view as SessionView)
      ? (input.view as SessionView)
      : 'terminal'
  const files = isRecord(input.files) ? input.files : {}
  const expanded = Array.isArray(files.expanded)
    ? [...new Set(files.expanded.filter(isProjectFilePath))].slice(0, SESSION_LIMITS.maxExpanded)
    : []
  return {
    id,
    tabs,
    active,
    view,
    files: {
      mode: files.mode === 'changed' ? 'changed' : 'all',
      expanded,
      selected: isProjectFilePath(files.selected) ? files.selected : null
    }
  }
}

/** Reads a session from disk or from the page; null when it isn't one. */
export function parseSession(input: unknown): Session | null {
  if (!isRecord(input) || input.version !== SESSION_VERSION) return null
  const panels = isRecord(input.panels) ? input.panels : {}
  const projects: SessionProject[] = []
  const seen = new Set<string | null>()
  for (const raw of Array.isArray(input.projects) ? input.projects : []) {
    const project = parseProject(raw)
    if (!project || seen.has(project.id)) continue
    seen.add(project.id)
    projects.push(project)
    if (projects.length >= SESSION_LIMITS.maxProjects) break
  }
  return {
    version: SESSION_VERSION,
    activeProjectId: isProjectId(input.activeProjectId) ? input.activeProjectId : null,
    panels: {
      sidebar: typeof panels.sidebar === 'boolean' ? panels.sidebar : true,
      files: typeof panels.files === 'boolean' ? panels.files : true
    },
    projects
  }
}

export function parseSavedSession(input: unknown): SavedSession {
  if (!isRecord(input)) return { ...EMPTY_SAVED_SESSION }
  const savedAt =
    typeof input.savedAt === 'number' && Number.isFinite(input.savedAt) && input.savedAt > 0
      ? input.savedAt
      : null
  const session = parseSession(input.session)
  return {
    restore: typeof input.restore === 'boolean' ? input.restore : true,
    savedAt: session ? savedAt : null,
    session
  }
}

/**
 * The parts of a session that tell whether anything changed since it was
 * saved. Where a shell happens to be is left out: it changes with every cd.
 */
export function sessionShape(session: Session): string {
  return JSON.stringify({
    ...session,
    projects: session.projects.map((project) => ({
      ...project,
      tabs: project.tabs.map((tab) => (tab.kind === 'terminal' ? { kind: 'terminal' } : tab))
    }))
  })
}

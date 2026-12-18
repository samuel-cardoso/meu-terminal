import {
  SESSION_VERSION,
  type Session,
  type SessionProject,
  type SessionTab
} from '@shared/session'
import { DEFAULT_FILES_VIEW, type FilesState } from './files'
import { viewOfCode, type CodeState } from './code'
import type { ServersState } from './servers'
import { activeKeyOf, tabsOf, type TerminalsState } from './terminals'

/** The parts of the app's state a session is made from. */
export interface SessionSources {
  terminals: Pick<TerminalsState, 'tabs' | 'activeByProject'>
  servers: Pick<ServersState, 'views'>
  files: Pick<FilesState, 'views'>
  code: Pick<CodeState, 'views'>
  /** The project on screen; null is the home folder. */
  activeProjectId: string | null
  /** Saved projects, in the list's order. */
  projectIds: readonly string[]
  panels: { sidebar: boolean; files: boolean }
}

/**
 * The session as things are now: every project that has tabs or a view of
 * its own, home folder first, then in the list's order. Shells' folders
 * are left null; {@link withShellFolders} fills them in when saving.
 */
export function captureSession(sources: SessionSources): Session {
  const projects: SessionProject[] = []
  for (const id of [null, ...sources.projectIds]) {
    const tabs = tabsOf(sources.terminals, id)
    const view = id === null ? undefined : sources.servers.views[id]
    const filesView = id === null ? undefined : sources.files.views[id]
    if (tabs.length === 0 && view === undefined && filesView === undefined) continue
    const activeKey = activeKeyOf({
      activeByProject: sources.terminals.activeByProject,
      projectId: id
    })
    const files = filesView ?? DEFAULT_FILES_VIEW
    projects.push({
      id,
      tabs: tabs.map((tab): SessionTab =>
        tab.kind === 'file' && tab.path !== null
          ? { kind: 'file', path: tab.path, mode: viewOfCode(sources.code, tab.key).mode }
          : { kind: 'terminal', cwd: null }
      ),
      active: tabs.findIndex((tab) => tab.key === activeKey),
      view: view ?? 'terminal',
      files: {
        mode: files.mode,
        expanded: [...files.expanded].sort(),
        selected: files.selected
      }
    })
  }
  return {
    version: SESSION_VERSION,
    activeProjectId: sources.activeProjectId,
    panels: { ...sources.panels },
    projects
  }
}

/** Adds the folder each shell is in, asking the main process by its terminal id. */
export async function withShellFolders(
  session: Session,
  terminals: Pick<TerminalsState, 'tabs'>,
  cwdOf: (ptyId: string) => Promise<string | null>
): Promise<Session> {
  const projects = await Promise.all(
    session.projects.map(async (project) => {
      const tabs = tabsOf(terminals, project.id)
      const filled = await Promise.all(
        project.tabs.map(async (tab, index): Promise<SessionTab> => {
          const ptyId = tabs[index]?.ptyId ?? null
          if (tab.kind !== 'terminal' || ptyId === null) return tab
          const cwd = await cwdOf(ptyId).catch(() => null)
          return { kind: 'terminal', cwd }
        })
      )
      return { ...project, tabs: filled }
    })
  )
  return { ...session, projects }
}

/** The stores a session is brought back into. */
export interface SessionTargets {
  terminals: Pick<TerminalsState, 'restore'>
  servers: Pick<ServersState, 'setView'>
  files: Pick<FilesState, 'setMode' | 'setExpanded' | 'select'>
  code: Pick<CodeState, 'setMode'>
}

/**
 * Opens a saved session: each project's tabs, view and file panel. Projects
 * that left the list since are skipped. Servers are not started: a view
 * that shows one waits for Start, as on any launch.
 */
export function applySession(
  session: Session,
  targets: SessionTargets,
  projectIds: readonly string[]
): void {
  const known = new Set(projectIds)
  for (const project of session.projects) {
    const { id } = project
    if (id !== null && !known.has(id)) continue
    const keys = targets.terminals.restore(id, project.tabs, project.active)
    project.tabs.forEach((tab, index) => {
      const key = keys[index]
      if (tab.kind === 'file' && key !== undefined && tab.mode === 'changes') {
        targets.code.setMode(key, 'changes')
      }
    })
    if (id === null) continue
    // Set even when they match the defaults, so the project counts as part
    // of the session again and nothing reads as changed right after opening.
    targets.servers.setView(id, project.view)
    targets.files.setMode(id, project.files.mode)
    targets.files.setExpanded(id, [...project.files.expanded])
    targets.files.select(id, project.files.selected)
  }
}

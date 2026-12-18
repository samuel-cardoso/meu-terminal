import { AGENT_NAMES, type AgentInfo } from '@shared/agents'
import type { Project } from '@shared/projects'
import type { ProjectRef, TerminalTab } from '@renderer/state/terminals'

/** An agent with the tab and project it runs in. */
export interface AgentRow {
  info: AgentInfo
  /** "Claude Code", or "Claude Code 2" when a project runs more than one. */
  name: string
  tabKey: string
  tabTitle: string
  projectId: ProjectRef
  project: Project | null
}

/**
 * Puts each agent next to its tab and project, in tab order. Agents whose
 * tab is gone (closing, for one) are left out.
 */
export function agentRows(
  agents: readonly AgentInfo[],
  tabs: readonly TerminalTab[],
  projects: readonly Project[]
): AgentRow[] {
  const byPty = new Map(agents.map((agent) => [agent.ptyId, agent]))
  const rows: AgentRow[] = []
  const seen = new Map<string, number>()
  for (const tab of tabs) {
    const info = tab.ptyId === null ? undefined : byPty.get(tab.ptyId)
    if (!info) continue
    const count = (seen.get(`${tab.projectId ?? ''}:${info.kind}`) ?? 0) + 1
    seen.set(`${tab.projectId ?? ''}:${info.kind}`, count)
    rows.push({
      info,
      name: count === 1 ? AGENT_NAMES[info.kind] : `${AGENT_NAMES[info.kind]} ${String(count)}`,
      tabKey: tab.key,
      tabTitle: tab.title,
      projectId: tab.projectId,
      project: projects.find((project) => project.id === tab.projectId) ?? null
    })
  }
  return rows
}

/** How many agents wait for an answer, by project ('' for the home folder). */
export function waitingByProject(rows: readonly AgentRow[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (row.info.status !== 'waiting') continue
    const key = row.projectId ?? ''
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/** A file's path inside a folder, or null when it lies outside. */
export function relativeTo(file: string, folder: string): string | null {
  const root = folder.endsWith('/') ? folder : `${folder}/`
  return file.startsWith(root) && file.length > root.length ? file.slice(root.length) : null
}

/**
 * The files agents changed in one project, by relative path, with the name
 * of the agent that changed each most recently.
 */
export function changedByAgents(rows: readonly AgentRow[], project: Project): Map<string, string> {
  const result = new Map<string, string>()
  const latest = new Map<string, number>()
  for (const row of rows) {
    if (row.projectId !== project.id) continue
    for (const file of row.info.files) {
      const path = relativeTo(file, project.path)
      if (path === null) continue
      const when = row.info.lastActivityAt
      if ((latest.get(path) ?? -1) < when) {
        latest.set(path, when)
        result.set(path, row.name)
      }
    }
  }
  return result
}

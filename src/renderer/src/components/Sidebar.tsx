import { useMemo, useState, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import { displayPath, type Project, type ProjectGroup } from '@shared/projects'
import { SIDEBAR_WIDTH } from '@shared/settings'
import { useMessages } from '@renderer/i18n/use-messages'
import type { ProjectsStoreHook } from '@renderer/state/projects'
import type { TerminalsStoreHook } from '@renderer/state/terminals'
import { SideResizeHandle } from './SideResizeHandle'
import { SIDEBAR_ID } from './sidebar-id'
import styles from './Sidebar.module.css'

interface SidebarProps {
  projects: ProjectsStoreHook
  terminals: TerminalsStoreHook
  onEdit: (projectId: string) => void
  /** The home folder's ⋯, which offers taking it off the list. */
  onEditHome?: () => void
  /** Projects whose dev server is up get a green dot. */
  runningServers?: ReadonlySet<string>
  /** Agents waiting for an answer, by project id ('' for the home folder). */
  agentsWaiting?: ReadonlyMap<string, number>
  /** Agents running in each group's projects, by group id. */
  agentsByGroup?: ReadonlyMap<string, { agents: number; waiting: number }>
  /** The group whose team of agents is on screen. */
  teamGroup?: string | null
  onOpenTeam?: (groupId: string) => void
  /** The list's width in px, and where a new one goes once dragged. */
  width?: number
  onWidthChange?: (width: number) => void
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg
    aria-hidden="true"
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={styles.chevron}
    data-open={open}
  >
    <path d="M9 6l6 6-6 6" />
  </svg>
)

const MoreIcon = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
)

/** Inline style that hands a project's color to its row through a CSS variable. */
const colorVar = (project: Project | null): CSSProperties =>
  ({
    '--row-color': project ? `var(--project-${project.color})` : 'var(--color-accent)'
  }) as CSSProperties

/**
 * The project list on the left, as in the prototype: the home folder on
 * top, projects without a group, then each group, which opens and closes.
 */
export function Sidebar({
  projects,
  terminals,
  onEdit,
  onEditHome,
  runningServers = new Set(),
  agentsWaiting = new Map(),
  agentsByGroup = new Map(),
  teamGroup = null,
  onOpenTeam,
  width = SIDEBAR_WIDTH.default,
  onWidthChange
}: SidebarProps) {
  const t = useMessages()
  // Follows the pointer while dragging and holds the new width until the
  // saved one comes back, as the file panel does.
  const [drag, setDrag] = useState<{ width: number; from: number } | null>(null)
  const shownWidth = drag?.from === width ? drag.width : width
  const setDragWidth = (next: number): void => {
    setDrag({ width: next, from: width })
  }
  const list = useStore(projects, (state) => state.projects)
  const groups = useStore(projects, (state) => state.groups)
  const activeId = useStore(projects, (state) => state.activeId)
  const homeDir = useStore(projects, (state) => state.homeDir)
  const homeHidden = useStore(projects, (state) => state.homeHidden)
  const tabs = useStore(terminals, (state) => state.tabs)
  const { select, toggleGroup } = projects.getState()

  const counts = useMemo(() => {
    const byProject = new Map<string | null, number>()
    for (const tab of tabs) byProject.set(tab.projectId, (byProject.get(tab.projectId) ?? 0) + 1)
    return byProject
  }, [tabs])

  const showHome = !homeHidden
  // The home folder can leave the list only while a project can take its place.
  const homeEditable = onEditHome !== undefined && list.length > 0
  const ungrouped = list.filter((project) => project.groupId === null)
  const sections = groups
    .map((group) => ({
      group,
      items: list.filter((project) => project.groupId === group.id)
    }))
    .filter((section) => section.items.length > 0)

  const row = (project: Project | null) => {
    const id = project?.id ?? null
    const current = id === activeId
    const name = project?.name ?? t.homeFolder
    const path = project ? displayPath(project.path, homeDir) : '~'
    const waiting = agentsWaiting.get(id ?? '') ?? 0
    return (
      <li
        key={id ?? '~home'}
        className={styles.row}
        data-current={current}
        style={colorVar(project)}
      >
        <button
          type="button"
          className={styles.pick}
          aria-current={current ? 'page' : undefined}
          title={project?.path ?? homeDir}
          onClick={() => {
            select(id)
          }}
        >
          <span aria-hidden="true" className={styles.bar} />
          <span className={styles.text}>
            <span className={styles.nameLine}>
              <span className={styles.name}>{name}</span>
              {id !== null && runningServers.has(id) && (
                <span className={styles.running} title={t.serverRunningDot}>
                  <span className="visually-hidden">, {t.serverRunningDot}</span>
                </span>
              )}
              {waiting > 0 && (
                <span className={styles.waiting} title={t.agentsWaitingCount(waiting)}>
                  <span aria-hidden="true">◆ {waiting}</span>
                  <span className="visually-hidden">, {t.agentsWaitingCount(waiting)}</span>
                </span>
              )}
            </span>
            <span className={styles.sub}>
              <span className={styles.path}>{path}</span>
              <span>{t.terminalCount(counts.get(id) ?? 0)}</span>
            </span>
          </span>
        </button>
        {(project !== null || homeEditable) && (
          <button
            type="button"
            className={styles.edit}
            aria-label={t.editProject(name)}
            title={t.editProject(name)}
            onClick={() => {
              if (project) onEdit(project.id)
              else onEditHome?.()
            }}
          >
            <MoreIcon />
          </button>
        )}
      </li>
    )
  }

  const section = ({ group, items }: { group: ProjectGroup; items: Project[] }) => {
    const open = !group.collapsed
    const listId = `group-${group.id}`
    const team = agentsByGroup.get(group.id)
    return (
      <div key={group.id} className={styles.section}>
        <div className={styles.groupHeader}>
          <button
            type="button"
            className={styles.groupButton}
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => {
              toggleGroup(group.id)
            }}
          >
            <Chevron open={open} />
            <span className={styles.groupName}>{group.name}</span>
            <span className={styles.count}>
              <span aria-hidden="true">{items.length}</span>
              <span className="visually-hidden">{t.projectCount(items.length)}</span>
            </span>
          </button>
          {team && team.agents > 0 && onOpenTeam && (
            <button
              type="button"
              className={styles.team}
              data-waiting={team.waiting > 0}
              aria-pressed={teamGroup === group.id}
              aria-label={`${t.agentsTeamButton(group.name)}${team.waiting > 0 ? `, ${t.agentsWaitingCount(team.waiting)}` : ''}`}
              title={t.agentsTeamButton(group.name)}
              onClick={() => {
                onOpenTeam(group.id)
              }}
            >
              <span aria-hidden="true">
                {team.waiting > 0 ? `◆ ${String(team.waiting)}` : `● ${String(team.agents)}`}
              </span>
            </button>
          )}
        </div>
        {open && (
          <ul id={listId} className={styles.list} aria-label={group.name}>
            {items.map(row)}
          </ul>
        )}
      </div>
    )
  }

  return (
    <nav
      id={SIDEBAR_ID}
      className={styles.sidebar}
      aria-label={t.projectsLabel}
      style={{ width: shownWidth }}
    >
      {onWidthChange && (
        <SideResizeHandle
          label={t.sidebarResize}
          edge="right"
          width={shownWidth}
          min={SIDEBAR_WIDTH.min}
          // Leave the terminal at least 480px beside the list.
          max={() =>
            Math.max(SIDEBAR_WIDTH.min, Math.min(SIDEBAR_WIDTH.max, window.innerWidth - 480))
          }
          onResize={setDragWidth}
          onCommit={(next) => {
            setDragWidth(next)
            onWidthChange(next)
          }}
          onReset={() => {
            setDragWidth(SIDEBAR_WIDTH.default)
            onWidthChange(SIDEBAR_WIDTH.default)
          }}
        />
      )}
      <div className={styles.scroll}>
        {(showHome || ungrouped.length > 0) && (
          <ul className={styles.list}>
            {showHome && row(null)}
            {ungrouped.map(row)}
          </ul>
        )}
        {sections.map(section)}
      </div>
    </nav>
  )
}

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { AgentInfo } from '@shared/agents'
import type { PickedFolder } from '@shared/ipc'
import { projectColors } from '@shared/theme/tokens'
import { displayPath } from '@shared/projects'
import { AgentsView } from './agents/AgentsView'
import { agentRows, changedByAgents, waitingByProject, type AgentRow } from './agents/rows'
import { flushAll } from './code/file-session'
import { CodeTab } from './components/CodeTab'
import { EmptyProject } from './components/EmptyProject'
import { FilesPanel } from './components/FilesPanel'
import { ProjectDialog, type ProjectDialogResult } from './components/ProjectDialog'
import { QuickSwitcher } from './components/QuickSwitcher'
import { ServerPane } from './components/ServerPane'
import { Sidebar } from './components/Sidebar'
import { StatusBar } from './components/StatusBar'
import { TabBar } from './components/TabBar'
import { TitleBar } from './components/TitleBar'
import { ViewSwitch } from './components/ViewSwitch'
import { useProjectFiles } from './files/use-project-files'
import { useMessages } from './i18n/use-messages'
import { createCodeStore, viewOfCode, type CodeOrigin } from './state/code'
import { createFilesStore, viewOfFiles } from './state/files'
import { suggestColor, toSaved } from './state/projects'
import { useProjectsStore } from './state/projects-context'
import { createServersStore, isServerUp, restartServer, stopServer, viewOf } from './state/servers'
import { useSettingsStore } from './state/settings-context'
import { activeKeyOf, createTerminalsStore, tabsOf, terminalsOf } from './state/terminals'
import { TerminalView } from './terminal/TerminalView'
import { useAppCommands } from './terminal/use-app-commands'
import styles from './App.module.css'

type DialogState = { mode: 'add'; folder: PickedFolder } | { mode: 'edit'; projectId: string }

export function App() {
  const t = useMessages()
  const settings = useSettingsStore()
  const projects = useProjectsStore()
  const theme = useStore(settings, (state) => state.settings.theme)
  const fontSize = useStore(settings, (state) => state.settings.terminalFontSize)
  const sidebarOpen = useStore(settings, (state) => state.settings.sidebarOpen)
  const filesOpen = useStore(settings, (state) => state.settings.filesOpen)
  const projectList = useStore(projects, (state) => state.projects)
  const groups = useStore(projects, (state) => state.groups)
  const activeId = useStore(projects, (state) => state.activeId)
  const homeDir = useStore(projects, (state) => state.homeDir)
  const [terminals] = useState(() => createTerminalsStore())
  const tabs = useStore(terminals, (state) => state.tabs)
  const shownProject = useStore(terminals, (state) => state.projectId)
  const activeKey = useStore(terminals, activeKeyOf)
  const shownTabs = useStore(
    terminals,
    useShallow((state) => tabsOf(state, state.projectId))
  )
  const [servers] = useState(() => createServersStore())
  const serverMap = useStore(servers, (state) => state.servers)
  const projectView = useStore(servers, (state) => viewOf(state, activeId))
  // A group's team of agents, opened from the sidebar, covers the project's view.
  const [teamGroup, setTeamGroup] = useState<string | null>(null)
  const view = teamGroup !== null ? 'agents' : projectView
  const [agents, setAgents] = useState<readonly AgentInfo[]>([])
  const agentList = useMemo(() => agentRows(agents, tabs, projectList), [agents, tabs, projectList])
  const agentsWaiting = useMemo(() => waitingByProject(agentList), [agentList])
  const agentsByGroup = useMemo(() => {
    const result = new Map<string, { agents: number; waiting: number }>()
    for (const row of agentList) {
      const groupId = row.project?.groupId
      if (!groupId) continue
      const entry = result.get(groupId) ?? { agents: 0, waiting: 0 }
      entry.agents += 1
      if (row.info.status === 'waiting') entry.waiting += 1
      result.set(groupId, entry)
    }
    return result
  }, [agentList])
  const runningServers = useMemo(
    () =>
      new Set(
        Object.entries(serverMap)
          .filter(([, server]) => isServerUp(server))
          .map(([id]) => id)
      ),
    [serverMap]
  )
  const [files] = useState(() => createFilesStore())
  const [code] = useState(() => createCodeStore())
  const diffLayout = useStore(settings, (state) => state.settings.diffLayout)
  const activeTab = shownTabs.find((tab) => tab.key === activeKey)
  const activeCode = useStore(code, (state) =>
    activeTab?.kind === 'file' ? viewOfCode(state, activeTab.key) : null
  )
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const { setTitle, closeTab } = terminals.getState()

  const active = projectList.find((project) => project.id === activeId) ?? null
  const activeFiles = useStore(files, (state) => (active ? state.snapshots[active.id] : undefined))
  // Only the shown project's folder is watched.
  useProjectFiles(files, active?.id ?? null)
  const projectById = (id: string | null) => projectList.find((project) => project.id === id)

  // Show the selected project's terminals; the others keep running hidden.
  useEffect(() => {
    terminals.getState().showProject(activeId)
  }, [terminals, activeId])

  useEffect(
    () =>
      window.meuTerminal.agents.onChanged((snapshot) => {
        setAgents(snapshot.agents)
      }),
    []
  )

  // Picking another project leaves the team view.
  useEffect(
    () =>
      projects.subscribe((state, previous) => {
        if (state.activeId !== previous.activeId) setTeamGroup(null)
      }),
    [projects]
  )

  // Before the window closes, unsaved editor text goes to disk.
  useEffect(() => window.meuTerminal.onFlush(flushAll), [])

  useEffect(() => {
    document.title = active ? `${active.name} · ${t.appName}` : t.appName
  }, [active, t.appName])

  const addProject = useCallback(() => {
    void window.meuTerminal.projects
      .pickFolder()
      .then((folder) => {
        if (folder) setDialog({ mode: 'add', folder })
      })
      .catch(() => undefined)
  }, [])

  /**
   * Saves the command first when it's new, so the main process (which only
   * runs saved commands) has it, then mounts a fresh terminal for the run.
   */
  const startServer = useCallback(
    (projectId: string, command: string) => {
      const project = projects.getState().projects.find((entry) => entry.id === projectId)
      if (!project || isServerUp(servers.getState().servers[projectId])) return
      void (async () => {
        if (project.serverCommand !== command) {
          projects.getState().updateProject(projectId, { serverCommand: command })
          await window.meuTerminal.projects.save(toSaved(projects.getState()))
        }
        servers.getState().begin(projectId)
      })().catch(() => undefined)
    },
    [projects, servers]
  )

  /** Shows a project's tab: selects the project, then the tab. */
  const showTab = (projectId: string | null, key: string): void => {
    projects.getState().select(projectId)
    terminals.getState().showProject(projectId)
    terminals.getState().select(key)
    if (projectId !== null) servers.getState().setView(projectId, 'terminal')
    setTeamGroup(null)
  }

  const openAgentFile = (row: AgentRow, path: string): void => {
    if (row.projectId === null) return
    const origin: CodeOrigin = { agent: row.name, team: teamGroup }
    projects.getState().select(row.projectId)
    terminals.getState().showProject(row.projectId)
    const key = terminals.getState().openFile(path)
    code.getState().setMode(key, 'changes')
    code.getState().setOrigin(key, origin)
    files.getState().reveal(row.projectId, path)
    if (!settings.getState().settings.filesOpen) {
      void settings
        .getState()
        .toggleFiles()
        .catch(() => undefined)
    }
    servers.getState().setView(row.projectId, 'terminal')
    setTeamGroup(null)
  }

  const backToAgents = (projectId: string, origin: CodeOrigin): void => {
    if (origin.team !== null) setTeamGroup(origin.team)
    else servers.getState().setView(projectId, 'agents')
  }

  const shownAgents =
    teamGroup !== null
      ? agentList.filter((row) => row.project?.groupId === teamGroup)
      : agentList.filter((row) => row.projectId === activeId)
  const team = groups.find((group) => group.id === teamGroup)
  const activeGroup = groups.find((group) => group.id === active?.groupId)
  const changedBy = useMemo(
    () => (active ? changedByAgents(agentList, active) : undefined),
    [agentList, active]
  )

  useAppCommands({
    terminals,
    settings,
    projects,
    servers,
    files,
    code,
    startServer,
    addProject,
    openQuickSwitcher: () => {
      setSwitcherOpen(true)
    }
  })

  const resolveGroup = (result: ProjectDialogResult): string | null =>
    result.newGroupName ? projects.getState().addGroup(result.newGroupName) : result.groupId

  const submitDialog = (result: ProjectDialogResult): void => {
    if (!dialog) return
    const store = projects.getState()
    if (dialog.mode === 'add') {
      const id = store.addProject({
        path: dialog.folder.path,
        name: result.name,
        color: result.color,
        groupId: resolveGroup(result)
      })
      if (id && result.serverCommand) {
        store.updateProject(id, { serverCommand: result.serverCommand })
      }
      if (id) store.select(id)
    } else {
      store.updateProject(dialog.projectId, {
        name: result.name,
        color: result.color,
        groupId: resolveGroup(result),
        serverCommand: result.serverCommand
      })
    }
    setDialog(null)
  }

  const editing = dialog?.mode === 'edit' ? projectById(dialog.projectId) : undefined

  const style = {
    '--project-color': active ? `var(--project-${active.color})` : 'var(--color-accent)'
  } as CSSProperties

  return (
    <div className={styles.app} style={style}>
      <TitleBar title={active?.name ?? t.appName} hasFiles={active !== null} />
      <div className={styles.body}>
        {sidebarOpen && (
          <Sidebar
            projects={projects}
            terminals={terminals}
            onAdd={addProject}
            onEdit={(projectId) => {
              setDialog({ mode: 'edit', projectId })
            }}
            runningServers={runningServers}
            agentsWaiting={agentsWaiting}
            agentsByGroup={agentsByGroup}
            teamGroup={teamGroup}
            onOpenTeam={(groupId) => {
              setTeamGroup((current) => (current === groupId ? null : groupId))
            }}
          />
        )}
        <div className={styles.workspace}>
          {active && (
            <ViewSwitch
              view={view}
              serverUp={runningServers.has(active.id)}
              agentsWaiting={agentsWaiting.get(active.id) ?? 0}
              onChange={(next) => {
                setTeamGroup(null)
                servers.getState().setView(active.id, next)
              }}
            />
          )}
          <div className={styles.content} data-view={view}>
            <section
              className={styles.serverArea}
              hidden={view === 'terminal' || view === 'agents'}
              aria-label={t.viewServer}
            >
              {projectList.map((project) => (
                <ServerPane
                  key={project.id}
                  project={project}
                  server={serverMap[project.id]}
                  active={project.id === activeId && (view === 'server' || view === 'split')}
                  theme={theme}
                  fontSize={fontSize}
                  onStart={(command) => {
                    startServer(project.id, command)
                  }}
                  onStop={() => {
                    void stopServer(servers, window.meuTerminal.server, project.id).catch(
                      () => undefined
                    )
                  }}
                  onRestart={() => {
                    if (isServerUp(servers.getState().servers[project.id])) {
                      void restartServer(servers, window.meuTerminal.server, project.id).catch(
                        () => undefined
                      )
                    } else if (project.serverCommand) {
                      startServer(project.id, project.serverCommand)
                    }
                  }}
                  onEdit={() => {
                    setDialog({ mode: 'edit', projectId: project.id })
                  }}
                  onStarted={(run, ptyId) => {
                    servers.getState().started(project.id, run, ptyId)
                  }}
                  onOutput={(run, data) => {
                    servers.getState().output(project.id, run, data)
                  }}
                  onExited={(run, code) => {
                    servers.getState().exited(project.id, run, code)
                  }}
                  onFailed={(run) => {
                    servers.getState().failed(project.id, run)
                  }}
                />
              ))}
            </section>
            {(view === 'agents' || agentList.length > 0) && (
              <AgentsView
                rows={shownAgents}
                team={team !== undefined}
                label={
                  team ? t.agentsTeamLabel(team.name) : t.agentsLabel(active?.name ?? t.homeFolder)
                }
                active={view === 'agents'}
                fontSize={fontSize}
                teamButton={
                  !team && activeGroup
                    ? {
                        label: t.agentsOpenTeam(activeGroup.name),
                        onClick: () => {
                          setTeamGroup(activeGroup.id)
                        }
                      }
                    : undefined
                }
                onAnswer={(row, answer) => {
                  void window.meuTerminal.agents
                    .answer(row.info.ptyId, answer)
                    .catch(() => undefined)
                }}
                onOpenFile={openAgentFile}
                onOpenTerminal={(row) => {
                  showTab(row.projectId, row.tabKey)
                }}
              />
            )}
            <section
              className={styles.terminalArea}
              hidden={view === 'server' || view === 'agents'}
            >
              <TabBar store={terminals} />
              <main className={styles.main}>
                {tabs.map((tab) => {
                  const project = projectById(tab.projectId)
                  const shown =
                    tab.projectId === shownProject &&
                    tab.key === activeKey &&
                    view !== 'server' &&
                    view !== 'agents'
                  if (tab.kind === 'file') {
                    if (!project || tab.path === null) return null
                    const path = tab.path
                    return (
                      <CodeTab
                        key={tab.key}
                        tabKey={tab.key}
                        projectId={project.id}
                        path={path}
                        active={shown}
                        theme={theme}
                        fontSize={fontSize}
                        cursorColor={projectColors[project.color][theme]}
                        change={files
                          .getState()
                          .snapshots[project.id]?.changes.find((entry) => entry.path === path)}
                        layout={diffLayout}
                        onLayoutChange={(layout) => {
                          void settings
                            .getState()
                            .setDiffLayout(layout)
                            .catch(() => undefined)
                        }}
                        code={code}
                        onBackToAgents={(origin) => {
                          backToAgents(project.id, origin)
                        }}
                      />
                    )
                  }
                  return (
                    <TerminalView
                      key={tab.key}
                      tabKey={tab.key}
                      active={shown}
                      theme={theme}
                      fontSize={fontSize}
                      cwd={project?.path}
                      cursorColor={project ? projectColors[project.color][theme] : undefined}
                      onTitleChange={setTitle}
                      onExit={closeTab}
                      onStarted={(ptyId) => {
                        terminals.getState().setPty(tab.key, ptyId)
                      }}
                    />
                  )
                })}
                {shownTabs.length === 0 && (
                  <EmptyProject
                    onNewTerminal={() => {
                      terminals.getState().newTab()
                    }}
                  />
                )}
              </main>
            </section>
          </div>
        </div>
        {active && filesOpen && (
          <FilesPanel
            projectId={active.id}
            store={files}
            fontSize={fontSize}
            changedBy={changedBy}
            onOpenFile={(path) => {
              const key = terminals.getState().openFile(path)
              // From the changed files, show what changed.
              if (viewOfFiles(files.getState(), active.id).mode === 'changed') {
                code.getState().setMode(key, 'changes')
              }
              if (view === 'server' || view === 'agents') {
                servers.getState().setView(active.id, 'terminal')
              }
              setTeamGroup(null)
            }}
          />
        )}
      </div>
      <StatusBar
        name={active?.name ?? t.homeFolder}
        path={active ? displayPath(active.path, homeDir) : '~'}
        files={activeFiles}
        editor={activeCode}
      />

      {dialog?.mode === 'add' && (
        <ProjectDialog
          mode="add"
          path={dialog.folder.path}
          homeDir={homeDir}
          initial={{ name: dialog.folder.name, color: suggestColor(projectList), groupId: null }}
          groups={groups}
          onSubmit={submitDialog}
          onClose={() => {
            setDialog(null)
          }}
        />
      )}
      {editing && (
        <ProjectDialog
          mode="edit"
          path={editing.path}
          homeDir={homeDir}
          initial={editing}
          groups={groups}
          openTerminals={terminalsOf(terminals.getState(), editing.id).length}
          onSubmit={submitDialog}
          onRemove={() => {
            void stopServer(servers, window.meuTerminal.server, editing.id).catch(() => undefined)
            servers.getState().forget(editing.id)
            files.getState().forget(editing.id)
            terminals.getState().closeProject(editing.id)
            projects.getState().removeProject(editing.id)
            setDialog(null)
          }}
          onClose={() => {
            setDialog(null)
          }}
        />
      )}
      {switcherOpen && (
        <QuickSwitcher
          projects={projectList}
          groups={groups}
          homeDir={homeDir}
          activeId={activeId}
          onPick={(projectId) => {
            projects.getState().select(projectId)
            setSwitcherOpen(false)
          }}
          onClose={() => {
            setSwitcherOpen(false)
          }}
        />
      )}
    </div>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { AgentInfo } from '@shared/agents'
import { APP_COMMANDS, type AppCommand } from '@shared/commands'
import type { PickedFolder } from '@shared/ipc'
import type { FontFamily } from '@shared/theme/fonts'
import { SPLIT_RATIO } from '@shared/settings'
import { projectColors } from '@shared/theme/tokens'
import { EMPTY_SAVED_SESSION, type SavedSession } from '@shared/session'
import { AgentsView } from './agents/AgentsView'
import { agentRows, changedByAgents, waitingByProject, type AgentRow } from './agents/rows'
import { flushAll } from './code/file-session'
import { CodeTab } from './components/CodeTab'
import { EmptyProject } from './components/EmptyProject'
import { FilesPanel } from './components/FilesPanel'
import { HomeDialog } from './components/HomeDialog'
import { ProjectDialog, type ProjectDialogResult } from './components/ProjectDialog'
import { installedFonts } from './settings/installed-fonts'
import { SettingsDialog } from './settings/SettingsDialog'
import { systemTheme, useSystemTheme } from './settings/use-system-theme'
import { CommandPalette } from './components/CommandPalette'
import { ServerPane } from './components/ServerPane'
import { OpenAsProjectButton } from './components/OpenAsProjectButton'
import { Sidebar } from './components/Sidebar'
import { SplitResizeHandle } from './components/SplitResizeHandle'
import { StatusBar } from './components/StatusBar'
import { UpdateChip } from './components/UpdateChip'
import { UsageChip } from './components/UsageChip'
import { TabBar } from './components/TabBar'
import { TitleBar } from './components/TitleBar'
import { ViewSwitch } from './components/ViewSwitch'
import { useProjectFiles } from './files/use-project-files'
import { useShellFolder } from './files/use-shell-folder'
import { useMessages } from './i18n/use-messages'
import { createCodeStore, viewOfCode, type CodeOrigin } from './state/code'
import { createFilesStore } from './state/files'
import { suggestColor, toSaved } from './state/projects'
import { useProjectsStore } from './state/projects-context'
import { createServersStore, isServerUp, restartServer, stopServer, viewOf } from './state/servers'
import { applySession } from './state/session'
import { useSettingsStore } from './state/settings-context'
import { activeKeyOf, createTerminalsStore, tabsOf, terminalsOf } from './state/terminals'
import { TerminalView } from './terminal/TerminalView'
import { runAppCommand, useAppCommands, type CommandContext } from './terminal/use-app-commands'
import { autoSaveSession } from './state/use-session'
import { useUpdate } from './update/use-update'
import { useUsage } from './usage/use-usage'
import styles from './App.module.css'

type DialogState =
  /** `moveTab`: a home-folder terminal to take into the project once it's added. */
  | { mode: 'add'; folder: PickedFolder; moveTab?: string }
  | { mode: 'edit'; projectId: string }
  | { mode: 'home' }

interface AppProps {
  /** The session saved last time, which the app always opens with. */
  savedSession?: SavedSession
}

/** Tab numbers 2 to 8 crowd the palette; ⌘1 and ⌘9 stand for them. */
const PALETTE_SKIPS = new Set<AppCommand>([
  'palette.open',
  'tabs.select.2',
  'tabs.select.3',
  'tabs.select.4',
  'tabs.select.5',
  'tabs.select.6',
  'tabs.select.7',
  'tabs.select.8'
])

/** Commands that act on a project, which the home folder isn't. */
const PROJECT_ONLY = new Set<AppCommand>([
  'server.startStop',
  'server.restart',
  'server.open',
  'view.server',
  'view.terminal',
  'view.split',
  'view.agents',
  'files.toggle'
])

export function App({ savedSession = EMPTY_SAVED_SESSION }: AppProps) {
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
  // The stores start with the saved session.
  const [stores] = useState(() => {
    const created = {
      terminals: createTerminalsStore(),
      servers: createServersStore(),
      files: createFilesStore(),
      code: createCodeStore()
    }
    const { projects: list, activeId: shown, homeHidden } = projects.getState()
    const saved = savedSession.session
    // The home folder's tabs stay closed while it's off the list.
    const session =
      saved && homeHidden
        ? { ...saved, projects: saved.projects.filter((project) => project.id !== null) }
        : saved
    if (session) {
      applySession(
        session,
        {
          terminals: created.terminals.getState(),
          servers: created.servers.getState(),
          files: created.files.getState()
        },
        list.map((project) => project.id)
      )
      // A project saved with every tab closed opens empty, as it was.
      if (!session.projects.some((project) => project.id === shown)) {
        created.terminals.getState().restore(shown, [], -1)
      }
    }
    return created
  })
  const { terminals, servers, files, code } = stores
  const tabs = useStore(terminals, (state) => state.tabs)
  const shownProject = useStore(terminals, (state) => state.projectId)
  const activeKey = useStore(terminals, activeKeyOf)
  const shownTabs = useStore(
    terminals,
    useShallow((state) => tabsOf(state, state.projectId))
  )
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
  const diffLayout = useStore(settings, (state) => state.settings.diffLayout)
  const filesWidth = useStore(settings, (state) => state.settings.filesWidth)
  const sidebarWidth = useStore(settings, (state) => state.settings.sidebarWidth)
  const splitRatio = useStore(settings, (state) => state.settings.splitRatio)
  // Follows the pointer while the split line is dragged, and holds the new
  // share until the saved one comes back, so the panes don't jump in between.
  const [splitDrag, setSplitDrag] = useState<{ ratio: number; from: number } | null>(null)
  const shownSplit = splitDrag?.from === splitRatio ? splitDrag.ratio : splitRatio
  const serverAreaRef = useRef<HTMLElement>(null)
  const terminalAreaRef = useRef<HTMLElement>(null)
  const saveSplit = (next: number): void => {
    setSplitDrag({ ratio: next, from: splitRatio })
    void settings
      .getState()
      .change({ splitRatio: next })
      .catch(() => undefined)
  }
  const activeTab = shownTabs.find((tab) => tab.key === activeKey)
  const activeCode = useStore(code, (state) =>
    activeTab?.kind === 'file' ? viewOfCode(state, activeTab.key) : null
  )
  const usage = useUsage()
  const update = useUpdate()
  const activeAgentKind = agents.find((agent) => agent.ptyId === activeTab?.ptyId)?.kind ?? null
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  // The fonts on this computer, measured when Settings first opens.
  const [fonts, setFonts] = useState<readonly FontFamily[] | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const openSettings = (): void => {
    setFonts((known) => known ?? installedFonts())
    setSettingsOpen(true)
  }
  useSystemTheme(settings)
  const isMac = window.meuTerminal.platform === 'darwin'
  const { setTitle, closeTab } = terminals.getState()

  const active = projectList.find((project) => project.id === activeId) ?? null
  // The home folder's file panel follows its terminal: the folder (or git
  // repository) the selected shell is in, found again after each cd.
  const homeShown = activeId === null
  const shownTerminal = shownTabs.find((tab) => tab.key === activeKey && tab.kind === 'terminal')
  const shellFolder = useShellFolder(shownTerminal?.ptyId ?? null, homeShown)
  /** Whose files the panel, the palette and the status bar show. */
  const filesId = active ? active.id : (shellFolder?.id ?? null)
  const activeFiles = useStore(files, (state) =>
    filesId === null ? undefined : state.snapshots[filesId]
  )
  // Only the shown project's folder is watched.
  useProjectFiles(files, filesId)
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

  // The session saves itself as things change. Before the window closes,
  // unsaved editor text goes to disk and the session is saved once more,
  // with the folder each shell is in by then.
  useEffect(() => {
    const api = window.meuTerminal
    const autoSave = autoSaveSession(
      { terminals, servers, files, settings, projects },
      {
        initial: savedSession,
        save: (session) => api.session.save(session),
        cwdOf: (ptyId) => api.terminal.cwd(ptyId)
      }
    )
    const stopFlush = api.onFlush(async () => {
      await Promise.all([flushAll(), autoSave.flush()])
    })
    return () => {
      stopFlush()
      autoSave.stop()
    }
  }, [terminals, servers, files, code, settings, projects, savedSession])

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

  const commandContext: CommandContext = {
    terminals,
    settings,
    projects,
    servers,
    files,
    code,
    startServer,
    addProject,
    openPalette: () => {
      setPaletteOpen(true)
    },
    openSettings
  }
  useAppCommands(commandContext)

  /** Folders are the same with or without a slash at the end. */
  const samePath = (a: string, b: string): boolean =>
    a.replace(/\/+$/, '') === b.replace(/\/+$/, '')
  const shellProject = shellFolder
    ? projectList.find((project) => samePath(project.path, shellFolder.root))
    : undefined

  /**
   * From the home folder: opens the project of the folder its terminal is
   * in, adding it first if it isn't in the list, and takes that terminal
   * along with whatever it runs.
   */
  const openShellAsProject = (): void => {
    if (!shellFolder || !shownTerminal) return
    if (shellProject) {
      terminals.getState().moveTab(shownTerminal.key, shellProject.id)
      servers.getState().setView(shellProject.id, 'terminal')
      projects.getState().select(shellProject.id)
    } else {
      setDialog({
        mode: 'add',
        folder: { path: shellFolder.root, name: shellFolder.name },
        moveTab: shownTerminal.key
      })
    }
  }

  /** Opens a file of the folder on screen in a tab, from the panel or ⌘K. */
  const openShownFile = (path: string): void => {
    if (active) {
      terminals.getState().openFile(path)
      if (view === 'server' || view === 'agents') {
        servers.getState().setView(active.id, 'terminal')
      }
    } else if (shellFolder) {
      terminals.getState().openFile(path, shellFolder.id)
    }
    setTeamGroup(null)
  }

  const paletteCommands = APP_COMMANDS.filter(
    (command) =>
      !PALETTE_SKIPS.has(command) &&
      (active !== null || !PROJECT_ONLY.has(command)) &&
      (command !== 'code.toggleSideBySide' || activeTab?.kind === 'file') &&
      (command !== 'server.open' || (active !== null && Boolean(serverMap[active.id]?.url)))
  )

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
      if (id && dialog.moveTab !== undefined) terminals.getState().moveTab(dialog.moveTab, id)
      if (id) store.select(id)
    } else if (dialog.mode === 'edit') {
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
      <TitleBar
        hasFiles={active !== null || homeShown}
        views={
          active ? (
            <ViewSwitch
              view={view}
              serverUp={runningServers.has(active.id)}
              agentsWaiting={agentsWaiting.get(active.id) ?? 0}
              onChange={(next) => {
                setTeamGroup(null)
                servers.getState().setView(active.id, next)
              }}
            />
          ) : shellFolder && shownTerminal ? (
            <OpenAsProjectButton
              folderName={shellFolder.name}
              saved={shellProject !== undefined}
              onOpen={openShellAsProject}
            />
          ) : undefined
        }
        onAddProject={addProject}
        onOpenSettings={openSettings}
      />
      <div className={styles.body}>
        {sidebarOpen && (
          <Sidebar
            projects={projects}
            terminals={terminals}
            onEdit={(projectId) => {
              setDialog({ mode: 'edit', projectId })
            }}
            onEditHome={() => {
              setDialog({ mode: 'home' })
            }}
            runningServers={runningServers}
            agentsWaiting={agentsWaiting}
            agentsByGroup={agentsByGroup}
            teamGroup={teamGroup}
            onOpenTeam={(groupId) => {
              setTeamGroup((current) => (current === groupId ? null : groupId))
            }}
            width={sidebarWidth}
            onWidthChange={(next) => {
              void settings
                .getState()
                .change({ sidebarWidth: next })
                .catch(() => undefined)
            }}
          />
        )}
        <div className={styles.workspace}>
          <div className={styles.content} data-view={view}>
            <section
              ref={serverAreaRef}
              className={styles.serverArea}
              hidden={view === 'terminal' || view === 'agents'}
              aria-label={t.viewServer}
              style={view === 'split' ? { flex: `${String(shownSplit)} 1 0` } : undefined}
            >
              {view === 'split' && (
                <SplitResizeHandle
                  label={t.splitResize}
                  ratio={shownSplit}
                  min={SPLIT_RATIO.min}
                  max={SPLIT_RATIO.max}
                  total={() =>
                    (serverAreaRef.current?.offsetHeight ?? 0) +
                    (terminalAreaRef.current?.offsetHeight ?? 0)
                  }
                  onResize={(next) => {
                    setSplitDrag({ ratio: next, from: splitRatio })
                  }}
                  onCommit={saveSplit}
                  onReset={() => {
                    saveSplit(SPLIT_RATIO.default)
                  }}
                />
              )}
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
              ref={terminalAreaRef}
              className={styles.terminalArea}
              hidden={view === 'server' || view === 'agents'}
              style={view === 'split' ? { flex: `${String(1 - shownSplit)} 1 0` } : undefined}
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
                    // A home-folder file belongs to the shell folder it was opened from.
                    const tabFilesId = tab.filesId ?? project?.id
                    if (tabFilesId === undefined || tab.path === null) return null
                    const path = tab.path
                    return (
                      <CodeTab
                        key={tab.key}
                        tabKey={tab.key}
                        projectId={tabFilesId}
                        path={path}
                        active={shown}
                        theme={theme}
                        fontSize={fontSize}
                        cursorColor={projectColors[project?.color ?? 'blue'][theme]}
                        change={files
                          .getState()
                          .snapshots[tabFilesId]?.changes.find((entry) => entry.path === path)}
                        layout={diffLayout}
                        onLayoutChange={(layout) => {
                          void settings
                            .getState()
                            .setDiffLayout(layout)
                            .catch(() => undefined)
                        }}
                        code={code}
                        onBackToAgents={(origin) => {
                          if (project) backToAgents(project.id, origin)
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
                      cwd={tab.cwd ?? project?.path}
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
        {(active !== null || homeShown) && filesOpen && (
          <FilesPanel
            projectId={filesId}
            store={files}
            fontSize={fontSize}
            changedBy={changedBy}
            width={filesWidth}
            onWidthChange={(next) => {
              void settings
                .getState()
                .change({ filesWidth: next })
                .catch(() => undefined)
            }}
            onOpenFile={openShownFile}
          />
        )}
      </div>
      <StatusBar
        files={activeFiles}
        editor={activeCode}
        update={
          <UpdateChip
            state={update}
            onDownload={() => {
              void window.meuTerminal.update.download()
            }}
            onRestart={() => {
              void window.meuTerminal.update.restart()
            }}
            onOpenPage={() => {
              void window.meuTerminal.update.openPage()
            }}
          />
        }
        usage={
          <UsageChip
            snapshot={usage}
            prefer={activeAgentKind}
            onLinkClaude={() => window.meuTerminal.usage.linkClaude()}
            onUnlinkClaude={() => window.meuTerminal.usage.unlinkClaude()}
          />
        }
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
      {dialog?.mode === 'home' && (
        <HomeDialog
          openTerminals={terminalsOf(terminals.getState(), null).length}
          onRemove={() => {
            // A project takes the screen first, then the home folder's tabs close.
            projects.getState().hideHome()
            terminals.getState().closeProject(null)
            setDialog(null)
          }}
          onClose={() => {
            setDialog(null)
          }}
        />
      )}
      {settingsOpen && (
        <SettingsDialog
          fonts={fonts ?? ['jetbrains-mono']}
          systemTheme={systemTheme}
          onClose={() => {
            setSettingsOpen(false)
          }}
        />
      )}
      {paletteOpen && (
        <CommandPalette
          projects={projectList}
          groups={groups}
          homeDir={homeDir}
          active={active}
          files={activeFiles?.files ?? []}
          commands={paletteCommands}
          isMac={isMac}
          onPickProject={(projectId) => {
            projects.getState().select(projectId)
            setPaletteOpen(false)
          }}
          onOpenFile={(path) => {
            setPaletteOpen(false)
            openShownFile(path)
          }}
          onRunCommand={(command) => {
            setPaletteOpen(false)
            runAppCommand(command, commandContext)
          }}
          onClose={() => {
            setPaletteOpen(false)
          }}
        />
      )}
    </div>
  )
}

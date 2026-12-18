import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { PickedFolder } from '@shared/ipc'
import { projectColors } from '@shared/theme/tokens'
import { displayPath } from '@shared/projects'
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
import { createCodeStore, viewOfCode } from './state/code'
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
  const view = useStore(servers, (state) => viewOf(state, activeId))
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
          />
        )}
        <div className={styles.workspace}>
          {active && (
            <ViewSwitch
              view={view}
              serverUp={runningServers.has(active.id)}
              onChange={(next) => {
                servers.getState().setView(active.id, next)
              }}
            />
          )}
          <div className={styles.content} data-view={view}>
            <section
              className={styles.serverArea}
              hidden={view === 'terminal'}
              aria-label={t.viewServer}
            >
              {projectList.map((project) => (
                <ServerPane
                  key={project.id}
                  project={project}
                  server={serverMap[project.id]}
                  active={project.id === activeId && view !== 'terminal'}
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
            <section className={styles.terminalArea} hidden={view === 'server'}>
              <TabBar store={terminals} />
              <main className={styles.main}>
                {tabs.map((tab) => {
                  const project = projectById(tab.projectId)
                  const shown =
                    tab.projectId === shownProject && tab.key === activeKey && view !== 'server'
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
            onOpenFile={(path) => {
              const key = terminals.getState().openFile(path)
              // From the changed files, show what changed.
              if (viewOfFiles(files.getState(), active.id).mode === 'changed') {
                code.getState().setMode(key, 'changes')
              }
              if (view === 'server') servers.getState().setView(active.id, 'terminal')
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

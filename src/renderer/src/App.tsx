import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { PickedFolder } from '@shared/ipc'
import { projectColors } from '@shared/theme/tokens'
import { EmptyProject } from './components/EmptyProject'
import { ProjectDialog, type ProjectDialogResult } from './components/ProjectDialog'
import { QuickSwitcher } from './components/QuickSwitcher'
import { Sidebar } from './components/Sidebar'
import { TabBar } from './components/TabBar'
import { TitleBar } from './components/TitleBar'
import { useMessages } from './i18n/use-messages'
import { suggestColor } from './state/projects'
import { useProjectsStore } from './state/projects-context'
import { useSettingsStore } from './state/settings-context'
import { activeKeyOf, createTerminalsStore, tabsOf } from './state/terminals'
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
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const { setTitle, closeTab } = terminals.getState()

  const active = projectList.find((project) => project.id === activeId) ?? null
  const projectById = (id: string | null) => projectList.find((project) => project.id === id)

  // Show the selected project's terminals; the others keep running hidden.
  useEffect(() => {
    terminals.getState().showProject(activeId)
  }, [terminals, activeId])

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

  useAppCommands({
    terminals,
    settings,
    projects,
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
      if (id) store.select(id)
    } else {
      store.updateProject(dialog.projectId, {
        name: result.name,
        color: result.color,
        groupId: resolveGroup(result)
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
      <TitleBar title={active?.name ?? t.appName} />
      <div className={styles.body}>
        {sidebarOpen && (
          <Sidebar
            projects={projects}
            terminals={terminals}
            onAdd={addProject}
            onEdit={(projectId) => {
              setDialog({ mode: 'edit', projectId })
            }}
          />
        )}
        <div className={styles.workspace}>
          <TabBar store={terminals} />
          <main className={styles.main}>
            {tabs.map((tab) => {
              const project = projectById(tab.projectId)
              return (
                <TerminalView
                  key={tab.key}
                  tabKey={tab.key}
                  active={tab.projectId === shownProject && tab.key === activeKey}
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
        </div>
      </div>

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
          openTerminals={tabsOf(terminals.getState(), editing.id).length}
          onSubmit={submitDialog}
          onRemove={() => {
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

import { useEffect, useRef } from 'react'
import type { AppCommand } from '@shared/commands'
import type { CodeStoreHook } from '@renderer/state/code'
import type { FilesStoreHook } from '@renderer/state/files'
import type { ProjectsStoreHook } from '@renderer/state/projects'
import {
  isServerUp,
  restartServer,
  stopServer,
  viewOf,
  type ServersStoreHook
} from '@renderer/state/servers'
import type { SettingsStoreHook } from '@renderer/state/settings'
import { activeKeyOf, type TerminalsStoreHook } from '@renderer/state/terminals'

export interface CommandContext {
  terminals: TerminalsStoreHook
  settings: SettingsStoreHook
  projects: ProjectsStoreHook
  servers: ServersStoreHook
  files: FilesStoreHook
  code: CodeStoreHook
  /** Saves the command if needed and starts the project's server. */
  startServer: (projectId: string, command: string) => void
  /** ⌘O: pick a folder and add it as a project. */
  addProject: () => void
  /** ⌘K: the palette of projects, files and commands. */
  openPalette: () => void
  /** ⌥⌘S: keep the tabs, views and open folders for the next launch. */
  saveSession: () => void
}

/** Runs a menu command (or its shortcut) against the app's state. */
export function runAppCommand(command: AppCommand, context: CommandContext): void {
  const tabs = context.terminals.getState()
  const prefs = context.settings.getState()
  const ignore = (): undefined => undefined

  if (command.startsWith('tabs.select.')) {
    tabs.selectIndex(Number(command.slice('tabs.select.'.length)))
    return
  }
  switch (command) {
    case 'tabs.new':
      tabs.newTab()
      break
    case 'tabs.close':
      tabs.closeActive()
      break
    case 'tabs.next':
      tabs.next()
      break
    case 'tabs.previous':
      tabs.previous()
      break
    case 'font.increase':
      void prefs.stepTerminalFontSize(1).catch(ignore)
      break
    case 'font.decrease':
      void prefs.stepTerminalFontSize(-1).catch(ignore)
      break
    case 'font.reset':
      void prefs.resetTerminalFontSize().catch(ignore)
      break
    case 'theme.toggle':
      void prefs.toggleTheme().catch(ignore)
      break
    case 'sidebar.toggle':
      void prefs.toggleSidebar().catch(ignore)
      break
    case 'files.toggle':
      void prefs.toggleFiles().catch(ignore)
      break
    case 'files.toggleChanged': {
      // Opens the panel on the changed files, or flips the filter if it's open.
      const projectId = context.projects.getState().activeId
      if (projectId === null) break
      if (prefs.settings.filesOpen) {
        context.files.getState().toggleChangedOnly(projectId)
      } else {
        context.files.getState().setMode(projectId, 'changed')
        void prefs.toggleFiles().catch(ignore)
      }
      break
    }
    case 'code.toggleChanges': {
      // Code tabs only; the header hides the switch when there's nothing to compare.
      const key = activeKeyOf(tabs)
      const tab = tabs.tabs.find((candidate) => candidate.key === key)
      if (tab?.kind === 'file') context.code.getState().toggleMode(tab.key)
      break
    }
    case 'projects.add':
      context.addProject()
      break
    case 'palette.open':
      context.openPalette()
      break
    case 'session.save':
      context.saveSession()
      break
    case 'projects.previous':
      context.projects.getState().back()
      break
    case 'server.startStop':
    case 'server.restart':
    case 'server.open':
    case 'view.server':
    case 'view.terminal':
    case 'view.split':
    case 'view.agents':
      runServerCommand(command, context)
      break
    default:
      break
  }
}

/** Server and view commands act on the project on screen; the home folder has neither. */
function runServerCommand(command: AppCommand, context: CommandContext): void {
  const { activeId, projects } = context.projects.getState()
  const project = projects.find((entry) => entry.id === activeId)
  if (!project) return
  const servers = context.servers.getState()
  const server = servers.servers[project.id]
  const view = viewOf(servers, project.id)
  const api = window.meuTerminal.server
  const ignore = (): undefined => undefined
  // Show the server when acting on it from the terminal view.
  const reveal = (): void => {
    if (view === 'terminal' || view === 'agents') servers.setView(project.id, 'split')
  }

  switch (command) {
    case 'view.server':
    case 'view.terminal':
      servers.setView(project.id, command === 'view.server' ? 'server' : 'terminal')
      break
    case 'view.split':
      servers.setView(project.id, view === 'split' ? 'terminal' : 'split')
      break
    case 'view.agents':
      servers.setView(project.id, view === 'agents' ? 'terminal' : 'agents')
      break
    case 'server.open':
      if (server?.url) void window.meuTerminal.openExternal(server.url).catch(ignore)
      break
    case 'server.startStop':
    case 'server.restart': {
      if (project.serverCommand === undefined) {
        // Nothing to run yet: show the place to type the command.
        if (view === 'terminal') servers.setView(project.id, 'server')
        break
      }
      reveal()
      if (command === 'server.startStop' && isServerUp(server)) {
        void stopServer(context.servers, api, project.id).catch(ignore)
      } else if (command === 'server.restart' && isServerUp(server)) {
        void restartServer(context.servers, api, project.id).catch(ignore)
      } else {
        context.startServer(project.id, project.serverCommand)
      }
      break
    }
    default:
      break
  }
}

export function useAppCommands(context: CommandContext): void {
  const latest = useRef(context)
  useEffect(() => {
    latest.current = context
  })
  useEffect(
    () =>
      window.meuTerminal.onCommand((command) => {
        runAppCommand(command, latest.current)
      }),
    []
  )
}

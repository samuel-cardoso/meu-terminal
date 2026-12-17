import { useEffect, useRef } from 'react'
import type { AppCommand } from '@shared/commands'
import type { ProjectsStoreHook } from '@renderer/state/projects'
import type { SettingsStoreHook } from '@renderer/state/settings'
import type { TerminalsStoreHook } from '@renderer/state/terminals'

export interface CommandContext {
  terminals: TerminalsStoreHook
  settings: SettingsStoreHook
  projects: ProjectsStoreHook
  /** ⌘O: pick a folder and add it as a project. */
  addProject: () => void
  /** ⌘K: the project switcher. */
  openQuickSwitcher: () => void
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
    case 'projects.add':
      context.addProject()
      break
    case 'projects.quickOpen':
      context.openQuickSwitcher()
      break
    case 'projects.previous':
      context.projects.getState().back()
      break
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

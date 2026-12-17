import { useEffect } from 'react'
import type { AppCommand } from '@shared/commands'
import type { SettingsStoreHook } from '@renderer/state/settings'
import type { TerminalsStoreHook } from '@renderer/state/terminals'

/** Runs a menu command (or its shortcut) against the app's state. */
export function runAppCommand(
  command: AppCommand,
  terminals: TerminalsStoreHook,
  settings: SettingsStoreHook
): void {
  const tabs = terminals.getState()
  const prefs = settings.getState()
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
    default:
      break
  }
}

export function useAppCommands(terminals: TerminalsStoreHook, settings: SettingsStoreHook): void {
  useEffect(
    () =>
      window.meuTerminal.onCommand((command) => {
        runAppCommand(command, terminals, settings)
      }),
    [terminals, settings]
  )
}

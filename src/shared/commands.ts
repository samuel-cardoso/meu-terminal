/**
 * Commands the app menu (and later the ⌘K palette) can run. The main
 * process sends them to the focused window; the renderer decides what
 * each one does.
 */
export const APP_COMMANDS = [
  'tabs.new',
  'tabs.close',
  'tabs.next',
  'tabs.previous',
  'tabs.select.1',
  'tabs.select.2',
  'tabs.select.3',
  'tabs.select.4',
  'tabs.select.5',
  'tabs.select.6',
  'tabs.select.7',
  'tabs.select.8',
  'tabs.select.9',
  'font.increase',
  'font.decrease',
  'font.reset',
  'theme.toggle',
  'projects.add',
  'projects.previous',
  'projects.quickOpen',
  'sidebar.toggle',
  'server.startStop',
  'server.restart',
  'server.open',
  'view.server',
  'view.terminal',
  'view.split',
  'view.agents',
  'files.toggle',
  'files.toggleChanged',
  'code.toggleChanges'
] as const

export type AppCommand = (typeof APP_COMMANDS)[number]

export function isAppCommand(value: unknown): value is AppCommand {
  return typeof value === 'string' && (APP_COMMANDS as readonly string[]).includes(value)
}

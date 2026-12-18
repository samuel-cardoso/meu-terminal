/**
 * Commands the app menu and the ⌘K palette can run. The main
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
  'code.toggleChanges',
  'session.save',
  'palette.open'
] as const

export type AppCommand = (typeof APP_COMMANDS)[number]

/**
 * Each command's shortcut, as an Electron accelerator. The menu and the
 * ⌘K palette both read it, so they can't disagree.
 */
export const COMMAND_KEYS: Readonly<Partial<Record<AppCommand, string>>> = {
  'tabs.new': 'CmdOrCtrl+T',
  'tabs.close': 'CmdOrCtrl+W',
  'tabs.next': 'CmdOrCtrl+Shift+]',
  'tabs.previous': 'CmdOrCtrl+Shift+[',
  'tabs.select.1': 'CmdOrCtrl+1',
  'tabs.select.2': 'CmdOrCtrl+2',
  'tabs.select.3': 'CmdOrCtrl+3',
  'tabs.select.4': 'CmdOrCtrl+4',
  'tabs.select.5': 'CmdOrCtrl+5',
  'tabs.select.6': 'CmdOrCtrl+6',
  'tabs.select.7': 'CmdOrCtrl+7',
  'tabs.select.8': 'CmdOrCtrl+8',
  'tabs.select.9': 'CmdOrCtrl+9',
  'font.increase': 'CmdOrCtrl+=',
  'font.decrease': 'CmdOrCtrl+-',
  'font.reset': 'CmdOrCtrl+0',
  'theme.toggle': 'CmdOrCtrl+Shift+L',
  'projects.add': 'CmdOrCtrl+O',
  'projects.previous': 'Ctrl+Tab',
  'palette.open': 'CmdOrCtrl+K',
  'sidebar.toggle': 'CmdOrCtrl+B',
  'server.startStop': 'CmdOrCtrl+Shift+R',
  'server.restart': 'CmdOrCtrl+R',
  'server.open': 'CmdOrCtrl+Shift+O',
  'view.server': 'CmdOrCtrl+Alt+1',
  'view.terminal': 'CmdOrCtrl+Alt+2',
  'view.split': 'CmdOrCtrl+D',
  'view.agents': 'CmdOrCtrl+Alt+3',
  'files.toggle': 'CmdOrCtrl+E',
  'files.toggleChanged': 'CmdOrCtrl+Shift+E',
  'code.toggleChanges': 'CmdOrCtrl+Shift+D',
  'session.save': 'CmdOrCtrl+Alt+S'
}

/**
 * Off the Mac, Ctrl plus a letter belongs to the shell (Ctrl+R searches
 * history, Ctrl+D ends input, Ctrl+W deletes a word), so letter shortcuts
 * add Shift there, as other Linux and Windows terminals do.
 */
export function platformAccelerator(accelerator: string, isMac: boolean): string {
  if (isMac || !/^CmdOrCtrl\+(Shift\+)?[A-Z]$/.test(accelerator)) return accelerator
  return accelerator.includes('Shift+')
    ? accelerator.replace('CmdOrCtrl+Shift+', 'Ctrl+Alt+Shift+')
    : accelerator.replace('CmdOrCtrl+', 'Ctrl+Shift+')
}

const MAC_SYMBOLS: Record<string, string> = {
  CmdOrCtrl: '⌘',
  Ctrl: '⌃',
  Alt: '⌥',
  Shift: '⇧',
  Tab: 'Tab',
  '-': '−'
}

/** A shortcut as people read it: ⌥⌘S on the Mac, Ctrl+Alt+S elsewhere. */
export function shortcutLabel(accelerator: string, isMac: boolean): string {
  const parts = platformAccelerator(accelerator, isMac).split('+')
  // A trailing "+" key splits into an empty last part.
  const keys = accelerator.endsWith('++') ? [...parts.slice(0, -2), '+'] : parts
  if (!isMac) return keys.map((key) => (key === 'CmdOrCtrl' ? 'Ctrl' : key)).join('+')
  const order = ['Ctrl', 'Alt', 'Shift', 'CmdOrCtrl']
  const modifiers = keys.slice(0, -1).sort((a, b) => order.indexOf(a) - order.indexOf(b))
  const key = keys.at(-1) ?? ''
  const symbol = (part: string): string => MAC_SYMBOLS[part] ?? part
  return modifiers.map(symbol).join('') + (key === 'Tab' ? ' Tab' : symbol(key))
}

export function isAppCommand(value: unknown): value is AppCommand {
  return typeof value === 'string' && (APP_COMMANDS as readonly string[]).includes(value)
}

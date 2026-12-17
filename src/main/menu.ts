import { app, Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { AppCommand } from '@shared/commands'

/** Words in the menu. The menu follows the system language, like the page. */
const LABELS = {
  en: {
    shell: 'Shell',
    newTab: 'New Tab',
    closeTab: 'Close Tab',
    view: 'View',
    biggerText: 'Bigger Text',
    smallerText: 'Smaller Text',
    actualSize: 'Default Text Size',
    toggleTheme: 'Switch Light/Dark Theme',
    window: 'Window',
    nextTab: 'Show Next Tab',
    previousTab: 'Show Previous Tab',
    tab: (n: number) => `Tab ${String(n)}`,
    addProject: 'Add Project…',
    goToProject: 'Go to Project…',
    previousProject: 'Back to Previous Project',
    toggleSidebar: 'Show/Hide Projects'
  },
  'pt-BR': {
    shell: 'Shell',
    newTab: 'Nova aba',
    closeTab: 'Fechar aba',
    view: 'Visualizar',
    biggerText: 'Aumentar texto',
    smallerText: 'Diminuir texto',
    actualSize: 'Tamanho padrão do texto',
    toggleTheme: 'Alternar tema claro/escuro',
    window: 'Janela',
    nextTab: 'Próxima aba',
    previousTab: 'Aba anterior',
    tab: (n: number) => `Aba ${String(n)}`,
    addProject: 'Adicionar projeto…',
    goToProject: 'Ir para projeto…',
    previousProject: 'Voltar ao projeto anterior',
    toggleSidebar: 'Mostrar/ocultar projetos'
  }
} as const

export function menuLocale(languages: readonly string[]): keyof typeof LABELS {
  return languages.some((language) => language.toLowerCase().startsWith('pt')) ? 'pt-BR' : 'en'
}

export function buildMenuTemplate(
  send: (command: AppCommand) => void,
  options: { platform: NodeJS.Platform; isDev: boolean; locale: keyof typeof LABELS }
): MenuItemConstructorOptions[] {
  const t = LABELS[options.locale]
  const isMac = options.platform === 'darwin'
  const item = (
    label: string,
    command: AppCommand,
    accelerator: string
  ): MenuItemConstructorOptions => ({
    id: command,
    label,
    accelerator,
    click: () => {
      send(command)
    }
  })

  const tabItems: MenuItemConstructorOptions[] = Array.from({ length: 9 }, (_, index) => {
    const n = index + 1
    return item(t.tab(n), `tabs.select.${String(n)}` as AppCommand, `CmdOrCtrl+${String(n)}`)
  })

  const template: MenuItemConstructorOptions[] = []
  if (isMac) template.push({ role: 'appMenu' })
  template.push(
    {
      label: t.shell,
      submenu: [
        item(t.newTab, 'tabs.new', 'CmdOrCtrl+T'),
        item(t.closeTab, 'tabs.close', 'CmdOrCtrl+W'),
        { type: 'separator' },
        item(t.addProject, 'projects.add', 'CmdOrCtrl+O'),
        item(t.goToProject, 'projects.quickOpen', 'CmdOrCtrl+K'),
        ...(isMac ? [] : [{ type: 'separator' } as const, { role: 'quit' } as const])
      ]
    },
    { role: 'editMenu' },
    {
      label: t.view,
      submenu: [
        item(t.biggerText, 'font.increase', 'CmdOrCtrl+='),
        // Hidden twin so Cmd/Ctrl with the plus key also works.
        { ...item(t.biggerText, 'font.increase', 'CmdOrCtrl+Plus'), visible: false },
        item(t.smallerText, 'font.decrease', 'CmdOrCtrl+-'),
        item(t.actualSize, 'font.reset', 'CmdOrCtrl+0'),
        { type: 'separator' },
        item(t.toggleTheme, 'theme.toggle', 'CmdOrCtrl+Shift+L'),
        item(t.toggleSidebar, 'sidebar.toggle', 'CmdOrCtrl+B'),
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(options.isDev
          ? [
              { type: 'separator' } as const,
              { role: 'reload' } as const,
              { role: 'toggleDevTools' } as const
            ]
          : [])
      ]
    },
    {
      label: t.window,
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        item(t.nextTab, 'tabs.next', 'CmdOrCtrl+Shift+]'),
        item(t.previousTab, 'tabs.previous', 'CmdOrCtrl+Shift+['),
        item(t.previousProject, 'projects.previous', 'Ctrl+Tab'),
        { type: 'separator' },
        ...tabItems,
        ...(isMac ? [{ type: 'separator' } as const, { role: 'front' } as const] : [])
      ]
    }
  )
  return template
}

export function installAppMenu(
  getWindow: () => BrowserWindow | null,
  sendCommand: (window: BrowserWindow, command: AppCommand) => void
): void {
  const template = buildMenuTemplate(
    (command) => {
      const window = getWindow()
      if (window) sendCommand(window, command)
    },
    {
      platform: process.platform,
      isDev: !app.isPackaged,
      locale: menuLocale(app.getPreferredSystemLanguages())
    }
  )
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

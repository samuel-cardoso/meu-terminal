import { app, Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import { COMMAND_KEYS, platformAccelerator, type AppCommand } from '@shared/commands'

/** Words in the menu. The menu follows the system language, like the page. */
const LABELS = {
  en: {
    about: 'About Meu Terminal',
    checkForUpdates: 'Check for Updates…',
    settings: 'Settings…',
    services: 'Services',
    hide: 'Hide Meu Terminal',
    hideOthers: 'Hide Others',
    showAll: 'Show All',
    quit: 'Quit Meu Terminal',
    file: 'File',
    edit: 'Edit',
    undo: 'Undo',
    redo: 'Redo',
    cut: 'Cut',
    copy: 'Copy',
    paste: 'Paste',
    selectAll: 'Select All',
    fullScreen: 'Toggle Full Screen',
    minimize: 'Minimize',
    zoom: 'Zoom',
    front: 'Bring All to Front',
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
    commandPalette: 'Commands and Projects…',
    previousProject: 'Back to Previous Project',
    toggleSidebar: 'Show/Hide Projects',
    startStopServer: 'Start/Stop Server',
    restartServer: 'Restart Server',
    openServer: 'Open in Browser',
    showServer: 'Show Server',
    showTerminal: 'Show Terminal',
    showSplit: 'Show Server and Terminal',
    showAgents: 'Show Agents',
    toggleFiles: 'Show/Hide Files',
    toggleChanged: 'Show Only Changed Files',
    toggleChanges: 'Show Code/Changes'
  },
  'pt-BR': {
    about: 'Sobre o Meu Terminal',
    checkForUpdates: 'Procurar atualizações…',
    settings: 'Configurações…',
    services: 'Serviços',
    hide: 'Ocultar Meu Terminal',
    hideOthers: 'Ocultar outros',
    showAll: 'Mostrar tudo',
    quit: 'Encerrar Meu Terminal',
    file: 'Arquivo',
    edit: 'Editar',
    undo: 'Desfazer',
    redo: 'Refazer',
    cut: 'Recortar',
    copy: 'Copiar',
    paste: 'Colar',
    selectAll: 'Selecionar tudo',
    fullScreen: 'Tela cheia',
    minimize: 'Minimizar',
    zoom: 'Zoom',
    front: 'Trazer tudo para a frente',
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
    commandPalette: 'Comandos e projetos…',
    previousProject: 'Voltar ao projeto anterior',
    toggleSidebar: 'Mostrar/ocultar projetos',
    startStopServer: 'Iniciar/parar servidor',
    restartServer: 'Reiniciar servidor',
    openServer: 'Abrir no navegador',
    showServer: 'Mostrar servidor',
    showTerminal: 'Mostrar terminal',
    showSplit: 'Mostrar servidor e terminal',
    showAgents: 'Mostrar agentes',
    toggleFiles: 'Mostrar/ocultar arquivos',
    toggleChanged: 'Mostrar só arquivos alterados',
    toggleChanges: 'Alternar código/mudanças'
  }
} as const

export function menuLocale(languages: readonly string[]): keyof typeof LABELS {
  return languages.some((language) => language.toLowerCase().startsWith('pt')) ? 'pt-BR' : 'en'
}

export function buildMenuTemplate(
  send: (command: AppCommand) => void,
  options: {
    platform: NodeJS.Platform
    isDev: boolean
    locale: keyof typeof LABELS
    /** Shown in the app menu when the app can look for new versions. */
    onCheckForUpdates?: () => void
  }
): MenuItemConstructorOptions[] {
  const t = LABELS[options.locale]
  const isMac = options.platform === 'darwin'
  const keys = (accelerator: string): string => platformAccelerator(accelerator, isMac)
  const item = (
    label: string,
    command: AppCommand,
    accelerator = COMMAND_KEYS[command]
  ): MenuItemConstructorOptions => ({
    id: command,
    label,
    ...(accelerator === undefined ? {} : { accelerator: keys(accelerator) }),
    click: () => {
      send(command)
    }
  })

  const tabItems: MenuItemConstructorOptions[] = Array.from({ length: 9 }, (_, index) => {
    const n = index + 1
    return item(t.tab(n), `tabs.select.${String(n)}` as AppCommand)
  })

  const template: MenuItemConstructorOptions[] = []
  if (isMac) {
    template.push({
      label: app.name,
      submenu: [
        { role: 'about', label: t.about },
        ...(options.onCheckForUpdates
          ? [
              {
                id: 'app.checkForUpdates',
                label: t.checkForUpdates,
                click: options.onCheckForUpdates
              }
            ]
          : []),
        { type: 'separator' },
        item(t.settings, 'settings.open'),
        { type: 'separator' },
        { role: 'services', label: t.services },
        { type: 'separator' },
        { role: 'hide', label: t.hide },
        { role: 'hideOthers', label: t.hideOthers },
        { role: 'unhide', label: t.showAll },
        { type: 'separator' },
        { role: 'quit', label: t.quit }
      ]
    })
  }
  template.push(
    {
      label: t.file,
      submenu: [
        item(t.newTab, 'tabs.new'),
        item(t.closeTab, 'tabs.close'),
        { type: 'separator' },
        item(t.addProject, 'projects.add'),
        item(t.commandPalette, 'palette.open'),
        ...(isMac
          ? []
          : [
              item(t.settings, 'settings.open'),
              { type: 'separator' } as const,
              { role: 'quit', label: t.quit } as const
            ])
      ]
    },
    {
      label: t.edit,
      submenu: [
        { role: 'undo', label: t.undo },
        { role: 'redo', label: t.redo },
        { type: 'separator' },
        { role: 'cut', label: t.cut },
        { role: 'copy', label: t.copy },
        { role: 'paste', label: t.paste },
        { role: 'selectAll', label: t.selectAll }
      ]
    },
    {
      label: t.view,
      submenu: [
        item(t.biggerText, 'font.increase'),
        // Hidden twin so Cmd/Ctrl with the plus key also works.
        { ...item(t.biggerText, 'font.increase', 'CmdOrCtrl+Plus'), visible: false },
        item(t.smallerText, 'font.decrease'),
        item(t.actualSize, 'font.reset'),
        { type: 'separator' },
        item(t.toggleTheme, 'theme.toggle'),
        item(t.toggleSidebar, 'sidebar.toggle'),
        item(t.toggleFiles, 'files.toggle'),
        item(t.toggleChanged, 'files.toggleChanged'),
        item(t.toggleChanges, 'code.toggleChanges'),
        { type: 'separator' },
        item(t.showServer, 'view.server'),
        item(t.showTerminal, 'view.terminal'),
        item(t.showSplit, 'view.split'),
        item(t.showAgents, 'view.agents'),
        { type: 'separator' },
        item(t.startStopServer, 'server.startStop'),
        item(t.restartServer, 'server.restart'),
        item(t.openServer, 'server.open'),
        { type: 'separator' },
        { role: 'togglefullscreen', label: t.fullScreen },
        ...(options.isDev
          ? [
              { type: 'separator' } as const,
              // ⌘R restarts the server, so reloading the page moves aside.
              { role: 'reload', accelerator: 'CmdOrCtrl+Alt+R' } as const,
              { role: 'toggleDevTools' } as const
            ]
          : [])
      ]
    },
    {
      label: t.window,
      submenu: [
        { role: 'minimize', label: t.minimize },
        { role: 'zoom', label: t.zoom },
        { type: 'separator' },
        item(t.nextTab, 'tabs.next'),
        item(t.previousTab, 'tabs.previous'),
        item(t.previousProject, 'projects.previous'),
        { type: 'separator' },
        ...tabItems,
        ...(isMac
          ? [{ type: 'separator' } as const, { role: 'front', label: t.front } as const]
          : [])
      ]
    }
  )
  return template
}

export function installAppMenu(
  getWindow: () => BrowserWindow | null,
  sendCommand: (window: BrowserWindow, command: AppCommand) => void,
  onCheckForUpdates?: () => void
): void {
  const template = buildMenuTemplate(
    (command) => {
      const window = getWindow()
      if (window) sendCommand(window, command)
    },
    {
      platform: process.platform,
      isDev: !app.isPackaged,
      locale: menuLocale(app.getPreferredSystemLanguages()),
      ...(onCheckForUpdates ? { onCheckForUpdates } : {})
    }
  )
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

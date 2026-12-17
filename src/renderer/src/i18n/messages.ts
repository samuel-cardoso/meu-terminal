import type { ProjectColor } from '@shared/theme/tokens'

/**
 * UI strings. The app follows the system language: Portuguese (Brazil)
 * when the system is in Portuguese, English otherwise.
 */
const en = {
  appName: 'Meu Terminal',
  titleBarLabel: 'Window title bar',
  switchToLight: 'Switch to light theme',
  switchToDark: 'Switch to dark theme',
  tabsLabel: 'Terminal tabs',
  newTab: 'New tab',
  closeTab: (title: string) => `Close tab ${title}`,
  biggerText: 'Bigger text',
  smallerText: 'Smaller text',
  textSize: (size: number) => `Text size ${String(size)}`,
  processExited: (code: number) => `[process exited with code ${String(code)}]`,
  shellFailed: 'Meu Terminal could not start your shell.',
  loadError: 'Meu Terminal could not load its settings.',
  projectsLabel: 'Projects',
  addProject: 'Add project',
  filterProjects: 'Filter projects',
  filterPlaceholder: 'Filter projects…',
  noProjectMatch: 'No project with that name.',
  homeFolder: 'Home folder',
  terminalCount: (n: number) =>
    n === 0 ? 'no terminals' : n === 1 ? '1 terminal' : `${String(n)} terminals`,
  projectCount: (n: number) => (n === 1 ? '1 project' : `${String(n)} projects`),
  backTo: (name: string) => `Back to ${name}`,
  editProject: (name: string) => `Edit ${name}`,
  showSidebar: 'Show projects',
  hideSidebar: 'Hide projects',
  newProjectTitle: 'New project',
  editProjectTitle: 'Edit project',
  folderLabel: 'Folder',
  nameLabel: 'Name',
  nameRequired: 'Give the project a name.',
  colorLabel: 'Color',
  groupLabel: 'Group',
  noGroup: 'No group',
  newGroupOption: 'New group…',
  newGroupName: 'Name of the new group',
  cancel: 'Cancel',
  addAction: 'Add project',
  saveAction: 'Save',
  removeProject: 'Remove from list',
  removeNote: (openTerminals: number) =>
    openTerminals === 0
      ? 'The folder stays on your Mac.'
      : `The folder stays on your Mac. Its ${openTerminals === 1 ? 'open terminal' : `${String(openTerminals)} open terminals`} will close.`,
  colorNames: {
    blue: 'Blue',
    cyan: 'Cyan',
    teal: 'Teal',
    green: 'Green',
    lime: 'Lime',
    yellow: 'Yellow',
    orange: 'Orange',
    red: 'Red',
    pink: 'Pink',
    purple: 'Purple'
  } satisfies Record<ProjectColor, string>,
  emptyProject: 'No terminal open in this project.',
  newTerminal: 'New terminal',
  quickOpenLabel: 'Go to project',
  quickOpenPlaceholder: 'Search projects…',
  quickOpenNone: 'Nothing found.',
  closeDialog: 'Close',
  viewLabel: 'Show',
  viewServer: 'Server',
  viewTerminal: 'Terminal',
  viewSplit: 'Split',
  serverTitle: 'Server',
  serverLabel: (name: string) => `Server of ${name}`,
  serverCommandLabel: 'Server command',
  serverCommandHint: 'Runs in the project folder. Leave empty if it has no server.',
  serverCommandPlaceholder: 'npm run dev',
  serverCommandInvalid: 'Use one line of up to 500 characters.',
  serverStart: 'Start',
  serverStop: 'Stop',
  serverRestart: 'Restart',
  serverOpen: 'Open',
  serverOpenLabel: (url: string) => `Open ${url} in the browser`,
  serverStatus: {
    starting: 'Starting',
    running: 'Running',
    stopping: 'Stopping',
    stopped: 'Stopped',
    failed: 'Could not start'
  },
  serverNoCommand: 'This project has no server command yet.',
  serverStoppedNote: 'The server is stopped.',
  serverSuggested: 'Suggested from package.json.',
  serverRunningDot: 'server running',
  serverExited: (code: number) => `[server stopped, code ${String(code)}]`,
  serverFailed: 'Meu Terminal could not start the server.',
  editServerCommand: 'Edit command'
}

export type Messages = typeof en

const ptBR: Messages = {
  appName: 'Meu Terminal',
  titleBarLabel: 'Barra de título da janela',
  switchToLight: 'Mudar para o tema claro',
  switchToDark: 'Mudar para o tema escuro',
  tabsLabel: 'Abas do terminal',
  newTab: 'Nova aba',
  closeTab: (title: string) => `Fechar aba ${title}`,
  biggerText: 'Aumentar texto',
  smallerText: 'Diminuir texto',
  textSize: (size: number) => `Tamanho do texto ${String(size)}`,
  processExited: (code: number) => `[processo encerrado com código ${String(code)}]`,
  shellFailed: 'O Meu Terminal não conseguiu abrir o seu shell.',
  loadError: 'O Meu Terminal não conseguiu carregar os ajustes.',
  projectsLabel: 'Projetos',
  addProject: 'Novo projeto',
  filterProjects: 'Filtrar projetos',
  filterPlaceholder: 'Filtrar projetos…',
  noProjectMatch: 'Nenhum projeto com esse nome.',
  homeFolder: 'Pasta pessoal',
  terminalCount: (n: number) =>
    n === 0 ? 'nenhum terminal' : n === 1 ? '1 terminal' : `${String(n)} terminais`,
  projectCount: (n: number) => (n === 1 ? '1 projeto' : `${String(n)} projetos`),
  backTo: (name: string) => `Voltar para ${name}`,
  editProject: (name: string) => `Editar ${name}`,
  showSidebar: 'Mostrar a barra de projetos',
  hideSidebar: 'Fechar a barra de projetos',
  newProjectTitle: 'Novo projeto',
  editProjectTitle: 'Editar projeto',
  folderLabel: 'Pasta',
  nameLabel: 'Nome',
  nameRequired: 'Dê um nome ao projeto.',
  colorLabel: 'Cor',
  groupLabel: 'Grupo',
  noGroup: 'Sem grupo',
  newGroupOption: 'Novo grupo…',
  newGroupName: 'Nome do novo grupo',
  cancel: 'Cancelar',
  addAction: 'Adicionar projeto',
  saveAction: 'Salvar',
  removeProject: 'Tirar da lista',
  removeNote: (openTerminals: number) =>
    openTerminals === 0
      ? 'A pasta continua no seu Mac.'
      : `A pasta continua no seu Mac. ${openTerminals === 1 ? 'O terminal aberto dele vai fechar' : `Os ${String(openTerminals)} terminais abertos dele vão fechar`}.`,
  colorNames: {
    blue: 'Azul',
    cyan: 'Ciano',
    teal: 'Verde-azulado',
    green: 'Verde',
    lime: 'Verde-limão',
    yellow: 'Amarelo',
    orange: 'Laranja',
    red: 'Vermelho',
    pink: 'Rosa',
    purple: 'Roxo'
  },
  emptyProject: 'Nenhum terminal aberto neste projeto.',
  newTerminal: 'Novo terminal',
  quickOpenLabel: 'Ir para projeto',
  quickOpenPlaceholder: 'Buscar projeto…',
  quickOpenNone: 'Nada encontrado.',
  closeDialog: 'Fechar',
  viewLabel: 'Mostrar',
  viewServer: 'Servidor',
  viewTerminal: 'Terminal',
  viewSplit: 'Dividido',
  serverTitle: 'Servidor',
  serverLabel: (name: string) => `Servidor de ${name}`,
  serverCommandLabel: 'Comando do servidor',
  serverCommandHint: 'Roda na pasta do projeto. Deixe vazio se ele não tem servidor.',
  serverCommandPlaceholder: 'npm run dev',
  serverCommandInvalid: 'Use uma linha de até 500 caracteres.',
  serverStart: 'Iniciar',
  serverStop: 'Parar',
  serverRestart: 'Reiniciar',
  serverOpen: 'Abrir',
  serverOpenLabel: (url: string) => `Abrir ${url} no navegador`,
  serverStatus: {
    starting: 'Iniciando',
    running: 'Rodando',
    stopping: 'Parando',
    stopped: 'Parado',
    failed: 'Não iniciou'
  },
  serverNoCommand: 'Este projeto ainda não tem comando de servidor.',
  serverStoppedNote: 'O servidor está parado.',
  serverSuggested: 'Sugerido pelo package.json.',
  serverRunningDot: 'servidor rodando',
  serverExited: (code: number) => `[servidor parado, código ${String(code)}]`,
  serverFailed: 'O Meu Terminal não conseguiu iniciar o servidor.',
  editServerCommand: 'Editar comando'
}

export type Locale = 'en' | 'pt-BR'

export const catalogs: Record<Locale, Messages> = { en, 'pt-BR': ptBR }

export function resolveLocale(languages: readonly string[]): Locale {
  return languages.some((lang) => lang.toLowerCase().startsWith('pt')) ? 'pt-BR' : 'en'
}

export function getMessages(languages: readonly string[] = navigator.languages): Messages {
  return catalogs[resolveLocale(languages)]
}

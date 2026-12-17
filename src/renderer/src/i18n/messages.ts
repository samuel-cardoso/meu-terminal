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
  loadError: 'Meu Terminal could not load its settings.'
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
  loadError: 'O Meu Terminal não conseguiu carregar os ajustes.'
}

export type Locale = 'en' | 'pt-BR'

export const catalogs: Record<Locale, Messages> = { en, 'pt-BR': ptBR }

export function resolveLocale(languages: readonly string[]): Locale {
  return languages.some((lang) => lang.toLowerCase().startsWith('pt')) ? 'pt-BR' : 'en'
}

export function getMessages(languages: readonly string[] = navigator.languages): Messages {
  return catalogs[resolveLocale(languages)]
}

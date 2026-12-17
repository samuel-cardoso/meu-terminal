/**
 * UI strings. The app follows the system language: Portuguese (Brazil)
 * when the system is in Portuguese, English otherwise.
 */
const en = {
  appName: 'Meu Terminal',
  titleBarLabel: 'Window title bar',
  switchToLight: 'Switch to light theme',
  switchToDark: 'Switch to dark theme',
  welcomeTitle: 'Meu Terminal',
  welcomeBody: 'The window is ready. Terminals arrive in the next version.',
  loadError: 'Meu Terminal could not load its settings.'
}

export type Messages = typeof en

const ptBR: Messages = {
  appName: 'Meu Terminal',
  titleBarLabel: 'Barra de título da janela',
  switchToLight: 'Mudar para o tema claro',
  switchToDark: 'Mudar para o tema escuro',
  welcomeTitle: 'Meu Terminal',
  welcomeBody: 'A janela está pronta. Os terminais chegam na próxima versão.',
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

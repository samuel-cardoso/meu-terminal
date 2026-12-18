/**
 * User settings persisted by the main process as a JSON file in the
 * app's userData folder. Everything that crosses the IPC boundary or is
 * read from disk goes through {@link parseSettings} first, so a corrupt
 * or hand-edited file can never crash the app.
 */
import { typography } from './theme/tokens'

export const THEMES = ['dark', 'light'] as const
export type Theme = (typeof THEMES)[number]

/** How the editor shows a file's changes: one column, or old and new side by side. */
export const DIFF_LAYOUTS = ['unified', 'split'] as const
export type DiffLayout = (typeof DIFF_LAYOUTS)[number]

export const SETTINGS_VERSION = 1

export const TERMINAL_FONT_SIZE = typography.terminalFontSize

export interface Settings {
  version: typeof SETTINGS_VERSION
  theme: Theme
  /** Font size in px shared by the terminal, file tree and editor. */
  terminalFontSize: number
  /** Whether the project list is showing (⌘B). */
  sidebarOpen: boolean
  /** Whether the file panel is showing (⌘E). */
  filesOpen: boolean
  /** How a code tab shows changes. */
  diffLayout: DiffLayout
}

/** Fields the renderer is allowed to change. */
export type SettingsPatch = Partial<Omit<Settings, 'version'>>

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  version: SETTINGS_VERSION,
  theme: 'dark',
  terminalFontSize: TERMINAL_FONT_SIZE.default,
  sidebarOpen: true,
  filesOpen: true,
  diffLayout: 'unified'
})

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value)
}

export function isDiffLayout(value: unknown): value is DiffLayout {
  return typeof value === 'string' && (DIFF_LAYOUTS as readonly string[]).includes(value)
}

export function isTerminalFontSize(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= TERMINAL_FONT_SIZE.min &&
    value <= TERMINAL_FONT_SIZE.max
  )
}

export function clampTerminalFontSize(value: number): number {
  return Math.min(TERMINAL_FONT_SIZE.max, Math.max(TERMINAL_FONT_SIZE.min, Math.round(value)))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Turns unknown input into valid settings. Unknown keys are dropped and
 * invalid values fall back to their defaults, field by field.
 */
export function parseSettings(input: unknown): Settings {
  const source = isRecord(input) ? input : {}
  return {
    version: SETTINGS_VERSION,
    theme: isTheme(source.theme) ? source.theme : DEFAULT_SETTINGS.theme,
    terminalFontSize: isTerminalFontSize(source.terminalFontSize)
      ? source.terminalFontSize
      : DEFAULT_SETTINGS.terminalFontSize,
    sidebarOpen:
      typeof source.sidebarOpen === 'boolean' ? source.sidebarOpen : DEFAULT_SETTINGS.sidebarOpen,
    filesOpen:
      typeof source.filesOpen === 'boolean' ? source.filesOpen : DEFAULT_SETTINGS.filesOpen,
    diffLayout: isDiffLayout(source.diffLayout) ? source.diffLayout : DEFAULT_SETTINGS.diffLayout
  }
}

/**
 * Validates a patch coming from the renderer. Returns `null` when the
 * patch holds anything other than known fields with valid values.
 */
export function parseSettingsPatch(input: unknown): SettingsPatch | null {
  if (!isRecord(input)) return null
  const patch: SettingsPatch = {}
  for (const [key, value] of Object.entries(input)) {
    switch (key) {
      case 'theme':
        if (!isTheme(value)) return null
        patch.theme = value
        break
      case 'terminalFontSize':
        if (!isTerminalFontSize(value)) return null
        patch.terminalFontSize = value
        break
      case 'sidebarOpen':
        if (typeof value !== 'boolean') return null
        patch.sidebarOpen = value
        break
      case 'filesOpen':
        if (typeof value !== 'boolean') return null
        patch.filesOpen = value
        break
      case 'diffLayout':
        if (!isDiffLayout(value)) return null
        patch.diffLayout = value
        break
      default:
        return null
    }
  }
  return patch
}

export function applySettingsPatch(settings: Settings, patch: SettingsPatch): Settings {
  return parseSettings({ ...settings, ...patch })
}

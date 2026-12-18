/**
 * User settings persisted by the main process as a JSON file in the
 * app's userData folder. Everything that crosses the IPC boundary or is
 * read from disk goes through {@link parseSettings} first, so a corrupt
 * or hand-edited file can never crash the app.
 */
import { FONT_FAMILIES, type FontFamily } from './theme/fonts'
import { typography } from './theme/tokens'

export const THEMES = ['dark', 'light'] as const
export type Theme = (typeof THEMES)[number]

/** How the editor shows a file's changes: one column, or old and new side by side. */
export const DIFF_LAYOUTS = ['unified', 'split'] as const
export type DiffLayout = (typeof DIFF_LAYOUTS)[number]

/** How the text cursor looks in the terminal and the editor. */
export const CURSOR_STYLES = ['bar', 'block', 'underline'] as const
export type CursorStyle = (typeof CURSOR_STYLES)[number]

/** Room between lines in the terminal and the editor. */
export const LINE_SPACINGS = ['compact', 'normal', 'relaxed'] as const
export type LineSpacing = (typeof LINE_SPACINGS)[number]

export { FONT_FAMILIES, type FontFamily } from './theme/fonts'

export const SETTINGS_VERSION = 1

export const TERMINAL_FONT_SIZE = typography.terminalFontSize

/** The file panel's width in px; drag its left edge to change it. */
export const FILES_WIDTH = { min: 220, max: 900, default: 320 } as const

/** The project list's width in px; drag its right edge to change it. */
export const SIDEBAR_WIDTH = { min: 200, max: 600, default: 300 } as const

/** In the split view, the server's share of the height; drag the line between them. */
export const SPLIT_RATIO = { min: 0.15, max: 0.85, default: 0.5 } as const

export interface Settings {
  version: typeof SETTINGS_VERSION
  theme: Theme
  /** Font size in px shared by the terminal, file tree and editor. */
  terminalFontSize: number
  /** Whether the project list is showing (⌘B). */
  sidebarOpen: boolean
  /** The project list's width in px. */
  sidebarWidth: number
  /** The server's share of the height in the split view, from 0 to 1. */
  splitRatio: number
  /** Whether the file panel is showing (⌘E). */
  filesOpen: boolean
  /** The file panel's width in px. */
  filesWidth: number
  /** How a code tab shows changes. */
  diffLayout: DiffLayout
  /** The theme follows the Mac's light or dark appearance; `theme` is then kept in step. */
  themeFollowsSystem: boolean
  /** The font of the whole window: terminal, file tree and editor. */
  fontFamily: FontFamily
  lineSpacing: LineSpacing
  cursorStyle: CursorStyle
  cursorBlink: boolean
  /** zsh shows the rest of a command from history in grey while you type. */
  shellSuggestions: boolean
}

/** Fields the renderer is allowed to change. */
export type SettingsPatch = Partial<Omit<Settings, 'version'>>

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  version: SETTINGS_VERSION,
  theme: 'dark',
  terminalFontSize: TERMINAL_FONT_SIZE.default,
  sidebarOpen: true,
  sidebarWidth: SIDEBAR_WIDTH.default,
  splitRatio: SPLIT_RATIO.default,
  filesOpen: true,
  filesWidth: FILES_WIDTH.default,
  diffLayout: 'unified',
  themeFollowsSystem: false,
  fontFamily: 'jetbrains-mono',
  lineSpacing: 'normal',
  // A thin bar, like a text editor's, so it never hides a letter.
  cursorStyle: 'bar',
  cursorBlink: false,
  shellSuggestions: true
})

const oneOf =
  <T extends string>(options: readonly T[]) =>
  (value: unknown): value is T =>
    typeof value === 'string' && (options as readonly string[]).includes(value)

export const isTheme = oneOf(THEMES)
export const isDiffLayout = oneOf(DIFF_LAYOUTS)
export const isCursorStyle = oneOf(CURSOR_STYLES)
export const isLineSpacing = oneOf(LINE_SPACINGS)
export const isFontFamily = oneOf(FONT_FAMILIES)

export function isTerminalFontSize(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= TERMINAL_FONT_SIZE.min &&
    value <= TERMINAL_FONT_SIZE.max
  )
}

export function isFilesWidth(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= FILES_WIDTH.min &&
    value <= FILES_WIDTH.max
  )
}

export function isSidebarWidth(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= SIDEBAR_WIDTH.min &&
    value <= SIDEBAR_WIDTH.max
  )
}

export function isSplitRatio(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= SPLIT_RATIO.min &&
    value <= SPLIT_RATIO.max
  )
}

export function clampTerminalFontSize(value: number): number {
  return Math.min(TERMINAL_FONT_SIZE.max, Math.max(TERMINAL_FONT_SIZE.min, Math.round(value)))
}

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'

type Field = Exclude<keyof Settings, 'version'>

/** How each field the renderer may change is checked. */
const FIELDS: { readonly [K in Field]: (value: unknown) => value is Settings[K] } = {
  theme: isTheme,
  terminalFontSize: isTerminalFontSize,
  sidebarOpen: isBoolean,
  sidebarWidth: isSidebarWidth,
  splitRatio: isSplitRatio,
  filesOpen: isBoolean,
  filesWidth: isFilesWidth,
  diffLayout: isDiffLayout,
  themeFollowsSystem: isBoolean,
  fontFamily: isFontFamily,
  lineSpacing: isLineSpacing,
  cursorStyle: isCursorStyle,
  cursorBlink: isBoolean,
  shellSuggestions: isBoolean
}

const isField = (key: string): key is Field => Object.hasOwn(FIELDS, key)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Turns unknown input into valid settings. Unknown keys are dropped and
 * invalid values fall back to their defaults, field by field.
 */
export function parseSettings(input: unknown): Settings {
  const source = isRecord(input) ? input : {}
  const settings: Settings = { ...DEFAULT_SETTINGS }
  for (const key of Object.keys(FIELDS) as Field[]) {
    const value = source[key]
    if (FIELDS[key](value)) Object.assign(settings, { [key]: value })
  }
  return settings
}

/**
 * Validates a patch coming from the renderer. Returns `null` when the
 * patch holds anything other than known fields with valid values.
 */
export function parseSettingsPatch(input: unknown): SettingsPatch | null {
  if (!isRecord(input)) return null
  const patch: SettingsPatch = {}
  for (const [key, value] of Object.entries(input)) {
    if (!isField(key) || !FIELDS[key](value)) return null
    Object.assign(patch, { [key]: value })
  }
  return patch
}

export function applySettingsPatch(settings: Settings, patch: SettingsPatch): Settings {
  return parseSettings({ ...settings, ...patch })
}

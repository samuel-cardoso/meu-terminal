/**
 * User settings persisted by the main process as a JSON file in the
 * app's userData folder. Everything that crosses the IPC boundary or is
 * read from disk goes through {@link parseSettings} first, so a corrupt
 * or hand-edited file can never crash the app.
 */

export const THEMES = ['dark', 'light'] as const
export type Theme = (typeof THEMES)[number]

export const SETTINGS_VERSION = 1

export interface Settings {
  version: typeof SETTINGS_VERSION
  theme: Theme
}

/** Fields the renderer is allowed to change. */
export type SettingsPatch = Partial<Omit<Settings, 'version'>>

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  version: SETTINGS_VERSION,
  theme: 'dark'
})

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value)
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
    theme: isTheme(source.theme) ? source.theme : DEFAULT_SETTINGS.theme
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
      default:
        return null
    }
  }
  return patch
}

export function applySettingsPatch(settings: Settings, patch: SettingsPatch): Settings {
  return parseSettings({ ...settings, ...patch })
}

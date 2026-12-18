import { create } from 'zustand'
import {
  clampTerminalFontSize,
  DEFAULT_SETTINGS,
  type DiffLayout,
  TERMINAL_FONT_SIZE,
  type Settings,
  type SettingsPatch,
  type Theme
} from '@shared/settings'
import { applyAppearance } from '@renderer/theme/apply-theme'

/** The theme as picked in Settings: one of the two, or the Mac's. */
export type ThemeChoice = Theme | 'system'

export const themeChoiceOf = (settings: Settings): ThemeChoice =>
  settings.themeFollowsSystem ? 'system' : settings.theme

/** What "Restore defaults" in Settings puts back. Panels stay as they are. */
const LOOK_DEFAULTS: SettingsPatch = {
  theme: DEFAULT_SETTINGS.theme,
  themeFollowsSystem: DEFAULT_SETTINGS.themeFollowsSystem,
  terminalFontSize: DEFAULT_SETTINGS.terminalFontSize,
  fontFamily: DEFAULT_SETTINGS.fontFamily,
  lineSpacing: DEFAULT_SETTINGS.lineSpacing,
  cursorStyle: DEFAULT_SETTINGS.cursorStyle,
  cursorBlink: DEFAULT_SETTINGS.cursorBlink,
  diffLayout: DEFAULT_SETTINGS.diffLayout,
  shellSuggestions: DEFAULT_SETTINGS.shellSuggestions
}

export interface SettingsState {
  settings: Settings
  /** Picks a theme; this stops following the Mac's appearance. */
  setTheme: (theme: Theme) => Promise<void>
  /** Settings' theme choice; `system` needs the Mac's theme right now. */
  setThemeChoice: (choice: ThemeChoice, systemTheme: Theme) => Promise<void>
  /** The Mac switched between light and dark; followed only when asked to. */
  followSystemTheme: (systemTheme: Theme) => Promise<void>
  /** Any other change made in Settings. */
  change: (patch: SettingsPatch) => Promise<void>
  /** Settings' "Restore defaults". */
  resetLook: () => Promise<void>
  toggleTheme: () => Promise<void>
  setTerminalFontSize: (size: number) => Promise<void>
  /** A+ / A−: one pixel at a time, within the allowed range. */
  stepTerminalFontSize: (delta: 1 | -1) => Promise<void>
  resetTerminalFontSize: () => Promise<void>
  /** ⌘B: shows or hides the project list. */
  toggleSidebar: () => Promise<void>
  toggleFiles: () => Promise<void>
  setDiffLayout: (layout: DiffLayout) => Promise<void>
}

/**
 * Renderer-side view of the settings. Changes apply on screen at once and
 * are then saved by the main process; if saving fails the change is undone.
 */
export const createSettingsStore = (initial: Settings) =>
  create<SettingsState>()((set, get) => {
    const save = async (patch: SettingsPatch): Promise<void> => {
      const previous = get().settings
      const next = { ...previous, ...patch }
      set({ settings: next })
      applyAppearance(next)
      try {
        const saved = await window.meuTerminal.settings.update(patch)
        set({ settings: saved })
        applyAppearance(saved)
      } catch (error) {
        set({ settings: previous })
        applyAppearance(previous)
        throw error
      }
    }

    return {
      settings: initial,

      async setTheme(theme) {
        const { settings } = get()
        if (settings.themeFollowsSystem) await save({ theme, themeFollowsSystem: false })
        else if (settings.theme !== theme) await save({ theme })
      },

      async setThemeChoice(choice, systemTheme) {
        if (choice === 'system') {
          if (!get().settings.themeFollowsSystem)
            await save({ theme: systemTheme, themeFollowsSystem: true })
        } else {
          await get().setTheme(choice)
        }
      },

      async followSystemTheme(systemTheme) {
        const { settings } = get()
        if (settings.themeFollowsSystem && settings.theme !== systemTheme)
          await save({ theme: systemTheme })
      },

      async change(patch) {
        const { settings } = get()
        const changed = Object.entries(patch).some(
          ([key, value]) => settings[key as keyof Settings] !== value
        )
        if (changed) await save(patch)
      },

      async resetLook() {
        await get().change(LOOK_DEFAULTS)
      },

      async toggleTheme() {
        await get().setTheme(get().settings.theme === 'dark' ? 'light' : 'dark')
      },

      async setTerminalFontSize(size) {
        const terminalFontSize = clampTerminalFontSize(size)
        if (get().settings.terminalFontSize !== terminalFontSize) await save({ terminalFontSize })
      },

      async stepTerminalFontSize(delta) {
        await get().setTerminalFontSize(get().settings.terminalFontSize + delta)
      },

      async resetTerminalFontSize() {
        await get().setTerminalFontSize(TERMINAL_FONT_SIZE.default)
      },

      async toggleSidebar() {
        await save({ sidebarOpen: !get().settings.sidebarOpen })
      },
      async toggleFiles() {
        await save({ filesOpen: !get().settings.filesOpen })
      },

      async setDiffLayout(diffLayout) {
        if (get().settings.diffLayout !== diffLayout) await save({ diffLayout })
      }
    }
  })

export type SettingsStoreHook = ReturnType<typeof createSettingsStore>

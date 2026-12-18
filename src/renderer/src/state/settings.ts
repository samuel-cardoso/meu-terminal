import { create } from 'zustand'
import {
  clampTerminalFontSize,
  type DiffLayout,
  TERMINAL_FONT_SIZE,
  type Settings,
  type SettingsPatch,
  type Theme
} from '@shared/settings'
import { applyTheme } from '@renderer/theme/apply-theme'

export interface SettingsState {
  settings: Settings
  setTheme: (theme: Theme) => Promise<void>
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
      applyTheme(next.theme)
      try {
        const saved = await window.meuTerminal.settings.update(patch)
        set({ settings: saved })
        applyTheme(saved.theme)
      } catch (error) {
        set({ settings: previous })
        applyTheme(previous.theme)
        throw error
      }
    }

    return {
      settings: initial,

      async setTheme(theme) {
        if (get().settings.theme !== theme) await save({ theme })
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

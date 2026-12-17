import { create } from 'zustand'
import type { Settings, Theme } from '@shared/settings'
import { applyTheme } from '@renderer/theme/apply-theme'

export interface SettingsState {
  settings: Settings
  setTheme: (theme: Theme) => Promise<void>
  toggleTheme: () => Promise<void>
}

/**
 * Renderer-side view of the settings. Changes apply on screen at once and
 * are then saved by the main process; if saving fails the change is undone.
 */
export const createSettingsStore = (initial: Settings) =>
  create<SettingsState>()((set, get) => ({
    settings: initial,

    async setTheme(theme) {
      const previous = get().settings
      if (previous.theme === theme) return
      set({ settings: { ...previous, theme } })
      applyTheme(theme)
      try {
        const saved = await window.meuTerminal.settings.update({ theme })
        set({ settings: saved })
        applyTheme(saved.theme)
      } catch (error) {
        set({ settings: previous })
        applyTheme(previous.theme)
        throw error
      }
    },

    async toggleTheme() {
      await get().setTheme(get().settings.theme === 'dark' ? 'light' : 'dark')
    }
  }))

export type SettingsStoreHook = ReturnType<typeof createSettingsStore>

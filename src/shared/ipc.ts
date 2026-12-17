import type { Settings, SettingsPatch } from './settings'

/** Every IPC channel name lives here so main and preload can't drift apart. */
export const IpcChannel = {
  SettingsGet: 'settings:get',
  SettingsUpdate: 'settings:update'
} as const

export type Platform = 'darwin' | 'win32' | 'linux' | 'other'

/** The API the preload script exposes to the renderer as `window.meuTerminal`. */
export interface MeuTerminalApi {
  readonly platform: Platform
  readonly settings: {
    get(): Promise<Settings>
    update(patch: SettingsPatch): Promise<Settings>
  }
}

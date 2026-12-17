import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannel, type MeuTerminalApi, type Platform } from '@shared/ipc'
import type { Settings, SettingsPatch } from '@shared/settings'

const platform: Platform =
  process.platform === 'darwin' || process.platform === 'win32' || process.platform === 'linux'
    ? process.platform
    : 'other'

/**
 * The only bridge between the page and the main process. It exposes a
 * small, typed API and never ipcRenderer itself.
 */
const api: MeuTerminalApi = {
  platform,
  settings: {
    get: () => ipcRenderer.invoke(IpcChannel.SettingsGet) as Promise<Settings>,
    update: (patch: SettingsPatch) =>
      ipcRenderer.invoke(IpcChannel.SettingsUpdate, patch) as Promise<Settings>
  }
}

contextBridge.exposeInMainWorld('meuTerminal', api)

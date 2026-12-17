import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { isAppCommand, type AppCommand } from '@shared/commands'
import { IpcChannel, type MeuTerminalApi, type Platform, type Unsubscribe } from '@shared/ipc'
import type { PtyCreated, PtyCreateOptions, PtyDataEvent, PtyExitEvent } from '@shared/pty'
import type { Settings, SettingsPatch } from '@shared/settings'

const platform: Platform =
  process.platform === 'darwin' || process.platform === 'win32' || process.platform === 'linux'
    ? process.platform
    : 'other'

/** Subscribes to a channel and hands back a function that unsubscribes. */
function subscribe(channel: string, listener: (payload: unknown) => void): Unsubscribe {
  const handler = (_event: IpcRendererEvent, payload: unknown): void => {
    listener(payload)
  }
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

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
  },
  terminal: {
    create: (options: PtyCreateOptions) =>
      ipcRenderer.invoke(IpcChannel.PtyCreate, options) as Promise<PtyCreated>,
    write: (id, data) => {
      ipcRenderer.send(IpcChannel.PtyWrite, id, data)
    },
    resize: (id, cols, rows) => {
      ipcRenderer.send(IpcChannel.PtyResize, id, { cols, rows })
    },
    kill: (id) => {
      ipcRenderer.send(IpcChannel.PtyKill, id)
    },
    onData: (listener) =>
      subscribe(IpcChannel.PtyData, (payload) => {
        listener(payload as PtyDataEvent)
      }),
    onExit: (listener) =>
      subscribe(IpcChannel.PtyExit, (payload) => {
        listener(payload as PtyExitEvent)
      })
  },
  openExternal: (url) => ipcRenderer.invoke(IpcChannel.OpenExternal, url) as Promise<void>,
  onCommand: (listener) =>
    subscribe(IpcChannel.AppCommand, (command) => {
      if (isAppCommand(command)) listener(command satisfies AppCommand)
    })
}

contextBridge.exposeInMainWorld('meuTerminal', api)

import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { isAppCommand, type AppCommand } from '@shared/commands'
import {
  IpcChannel,
  type ClipboardImage,
  type MeuTerminalApi,
  type PickedFolder,
  type Platform,
  type ProjectsSnapshot,
  type Unsubscribe
} from '@shared/ipc'
import type { AgentsSnapshot } from '@shared/agents'
import type { UpdateState } from '@shared/update'
import type { UsageLinkResult, UsageSnapshot } from '@shared/usage'
import type {
  FileContent,
  FilesSnapshot,
  FilesTouched,
  FileWriteResult,
  ShellFolder
} from '@shared/files'
import type { ProjectsState } from '@shared/projects'
import type { PtyCreated, PtyCreateOptions, PtyDataEvent, PtyExitEvent } from '@shared/pty'
import type { SavedSession, Session } from '@shared/session'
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
    cwd: (id) => ipcRenderer.invoke(IpcChannel.PtyCwd, id) as Promise<string | null>,
    onData: (listener) =>
      subscribe(IpcChannel.PtyData, (payload) => {
        listener(payload as PtyDataEvent)
      }),
    onExit: (listener) =>
      subscribe(IpcChannel.PtyExit, (payload) => {
        listener(payload as PtyExitEvent)
      })
  },
  projects: {
    get: () => ipcRenderer.invoke(IpcChannel.ProjectsGet) as Promise<ProjectsSnapshot>,
    save: (state: ProjectsState) =>
      ipcRenderer.invoke(IpcChannel.ProjectsSave, state) as Promise<ProjectsState>,
    pickFolder: () => ipcRenderer.invoke(IpcChannel.PickFolder) as Promise<PickedFolder | null>
  },
  server: {
    suggest: (projectId) =>
      ipcRenderer.invoke(IpcChannel.ServerSuggest, projectId) as Promise<string | null>,
    start: (projectId, size) =>
      ipcRenderer.invoke(IpcChannel.ServerStart, projectId, size) as Promise<PtyCreated>,
    stop: (id) => ipcRenderer.invoke(IpcChannel.ServerStop, id) as Promise<void>
  },
  files: {
    shellFolder: (ptyId) =>
      ipcRenderer.invoke(IpcChannel.FilesShellFolder, ptyId) as Promise<ShellFolder | null>,
    open: (projectId) =>
      ipcRenderer.invoke(IpcChannel.FilesOpen, projectId) as Promise<FilesSnapshot>,
    close: (projectId) => {
      ipcRenderer.send(IpcChannel.FilesClose, projectId)
    },
    onChanged: (listener) =>
      subscribe(IpcChannel.FilesChanged, (payload) => {
        listener(payload as FilesSnapshot)
      }),
    onTouched: (listener) =>
      subscribe(IpcChannel.FilesTouched, (payload) => {
        listener(payload as FilesTouched)
      }),
    read: (projectId, path) =>
      ipcRenderer.invoke(IpcChannel.FilesRead, projectId, path) as Promise<FileContent>,
    write: (projectId, path, content, baseMtimeMs) =>
      ipcRenderer.invoke(
        IpcChannel.FilesWrite,
        projectId,
        path,
        content,
        baseMtimeMs
      ) as Promise<FileWriteResult>,
    original: (projectId, path) =>
      ipcRenderer.invoke(IpcChannel.FilesOriginal, projectId, path) as Promise<string | null>
  },
  agents: {
    onChanged: (listener) =>
      subscribe(IpcChannel.AgentsChanged, (payload) => {
        listener(payload as AgentsSnapshot)
      }),
    answer: (ptyId, answer) =>
      ipcRenderer.invoke(IpcChannel.AgentsAnswer, ptyId, answer) as Promise<boolean>
  },
  session: {
    get: () => ipcRenderer.invoke(IpcChannel.SessionGet) as Promise<SavedSession>,
    save: (session: Session) =>
      ipcRenderer.invoke(IpcChannel.SessionSave, session) as Promise<SavedSession>
  },
  usage: {
    get: () => ipcRenderer.invoke(IpcChannel.UsageGet) as Promise<UsageSnapshot>,
    onChanged: (listener) =>
      subscribe(IpcChannel.UsageChanged, (payload) => {
        listener(payload as UsageSnapshot)
      }),
    linkClaude: () => ipcRenderer.invoke(IpcChannel.UsageLinkClaude) as Promise<UsageLinkResult>,
    unlinkClaude: () => ipcRenderer.invoke(IpcChannel.UsageUnlinkClaude) as Promise<UsageLinkResult>
  },
  update: {
    get: () => ipcRenderer.invoke(IpcChannel.UpdateGet) as Promise<UpdateState>,
    onChanged: (listener) =>
      subscribe(IpcChannel.UpdateChanged, (payload) => {
        listener(payload as UpdateState)
      }),
    download: () => ipcRenderer.invoke(IpcChannel.UpdateDownload) as Promise<void>,
    restart: () => ipcRenderer.invoke(IpcChannel.UpdateRestart) as Promise<void>,
    openPage: () => ipcRenderer.invoke(IpcChannel.UpdateOpenPage) as Promise<void>
  },
  openExternal: (url) => ipcRenderer.invoke(IpcChannel.OpenExternal, url) as Promise<void>,
  clipboard: {
    image: () => ipcRenderer.invoke(IpcChannel.ClipboardImage) as Promise<ClipboardImage | null>
  },
  onCommand: (listener) =>
    subscribe(IpcChannel.AppCommand, (command) => {
      if (isAppCommand(command)) listener(command satisfies AppCommand)
    }),
  onFlush: (listener) =>
    subscribe(IpcChannel.AppFlush, (request) => {
      void listener()
        .catch(() => undefined)
        .finally(() => {
          ipcRenderer.send(IpcChannel.AppFlushed, request)
        })
    })
}

contextBridge.exposeInMainWorld('meuTerminal', api)

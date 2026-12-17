import type { AppCommand } from './commands'
import type { ProjectsState } from './projects'
import type { PtyCreated, PtyCreateOptions, PtyDataEvent, PtyExitEvent } from './pty'
import type { Settings, SettingsPatch } from './settings'

/** Every IPC channel name lives here so main and preload can't drift apart. */
export const IpcChannel = {
  SettingsGet: 'settings:get',
  SettingsUpdate: 'settings:update',
  PtyCreate: 'pty:create',
  PtyWrite: 'pty:write',
  PtyResize: 'pty:resize',
  PtyKill: 'pty:kill',
  PtyData: 'pty:data',
  PtyExit: 'pty:exit',
  ProjectsGet: 'projects:get',
  ProjectsSave: 'projects:save',
  PickFolder: 'dialog:pick-folder',
  OpenExternal: 'shell:open-external',
  AppCommand: 'app:command'
} as const

export type Platform = 'darwin' | 'win32' | 'linux' | 'other'

export type Unsubscribe = () => void

export interface ProjectsSnapshot {
  state: ProjectsState
  /** The user's home folder, for the built-in home entry and for showing ~ in paths. */
  homeDir: string
}

export interface PickedFolder {
  path: string
  /** The folder's own name, a good default for the project name. */
  name: string
}

/** The API the preload script exposes to the renderer as `window.meuTerminal`. */
export interface MeuTerminalApi {
  readonly platform: Platform
  readonly settings: {
    get(): Promise<Settings>
    update(patch: SettingsPatch): Promise<Settings>
  }
  readonly terminal: {
    create(options: PtyCreateOptions): Promise<PtyCreated>
    write(id: string, data: string): void
    resize(id: string, cols: number, rows: number): void
    kill(id: string): void
    onData(listener: (event: PtyDataEvent) => void): Unsubscribe
    onExit(listener: (event: PtyExitEvent) => void): Unsubscribe
  }
  readonly projects: {
    get(): Promise<ProjectsSnapshot>
    save(state: ProjectsState): Promise<ProjectsState>
    /** Shows the system folder picker. Resolves to null when cancelled. */
    pickFolder(): Promise<PickedFolder | null>
  }
  /** Opens an http(s) link in the default browser. */
  openExternal(url: string): Promise<void>
  /** Commands from the app menu and its keyboard shortcuts. */
  onCommand(listener: (command: AppCommand) => void): Unsubscribe
}

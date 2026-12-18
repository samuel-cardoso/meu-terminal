import type { AppCommand } from './commands'
import type {
  FileContent,
  FilesSnapshot,
  FilesTouched,
  FileWriteResult,
  ShellFolder
} from './files'
import type { ProjectsState } from './projects'
import type { AgentAnswer, AgentsSnapshot } from './agents'
import type { PtyCreated, PtyCreateOptions, PtyDataEvent, PtyExitEvent, PtySize } from './pty'
import type { SavedSession, Session } from './session'
import type { Settings, SettingsPatch } from './settings'
import type { UpdateState } from './update'
import type { UsageLinkResult, UsageSnapshot } from './usage'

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
  PtyCwd: 'pty:cwd',
  ProjectsGet: 'projects:get',
  ProjectsSave: 'projects:save',
  PickFolder: 'dialog:pick-folder',
  ServerSuggest: 'server:suggest',
  ServerStart: 'server:start',
  ServerStop: 'server:stop',
  FilesOpen: 'files:open',
  FilesClose: 'files:close',
  FilesChanged: 'files:changed',
  FilesTouched: 'files:touched',
  FilesRead: 'files:read',
  FilesWrite: 'files:write',
  FilesOriginal: 'files:original',
  FilesShellFolder: 'files:shell-folder',
  AgentsChanged: 'agents:changed',
  AgentsAnswer: 'agents:answer',
  SessionGet: 'session:get',
  SessionSave: 'session:save',
  UsageGet: 'usage:get',
  UsageChanged: 'usage:changed',
  UsageLinkClaude: 'usage:link-claude',
  UsageUnlinkClaude: 'usage:unlink-claude',
  UpdateGet: 'update:get',
  UpdateChanged: 'update:changed',
  UpdateDownload: 'update:download',
  UpdateRestart: 'update:restart',
  UpdateOpenPage: 'update:open-page',
  AppFlush: 'app:flush',
  AppFlushed: 'app:flushed',
  OpenExternal: 'shell:open-external',
  ClipboardImage: 'clipboard:image',
  AppCommand: 'app:command'
} as const

export type Platform = 'darwin' | 'win32' | 'linux' | 'other'

export type Unsubscribe = () => void

/**
 * A picture on the clipboard, made small enough for a preview. It lives in
 * the page's memory only and is never saved.
 */
export interface ClipboardImage {
  /** A PNG data URL. */
  dataUrl: string
  width: number
  height: number
}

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
    /** The folder the shell is in right now, or null when it can't be read. */
    cwd(id: string): Promise<string | null>
    onData(listener: (event: PtyDataEvent) => void): Unsubscribe
    onExit(listener: (event: PtyExitEvent) => void): Unsubscribe
  }
  readonly projects: {
    get(): Promise<ProjectsSnapshot>
    save(state: ProjectsState): Promise<ProjectsState>
    /** Shows the system folder picker. Resolves to null when cancelled. */
    pickFolder(): Promise<PickedFolder | null>
  }
  /**
   * A project's dev server runs in a terminal of its own. Its output and
   * exit arrive through terminal.onData and terminal.onExit.
   */
  readonly server: {
    /** A command guessed from the project's package.json, or null. */
    suggest(projectId: string): Promise<string | null>
    /** Runs the project's saved server command in its folder. */
    start(projectId: string, size: PtySize): Promise<PtyCreated>
    /** Stops the server and everything it started; resolves once they're gone. */
    stop(id: string): Promise<void>
  }
  /**
   * A saved project's files and git changes. While a project is open its
   * folder is watched, and onChanged hears about every change.
   */
  readonly files: {
    /**
     * The folder a home-folder terminal is in, whose files the panel can
     * show under the returned id; null for home itself and above.
     */
    shellFolder(ptyId: string): Promise<ShellFolder | null>
    open(projectId: string): Promise<FilesSnapshot>
    close(projectId: string): void
    onChanged(listener: (snapshot: FilesSnapshot) => void): Unsubscribe
    /** Hears which paths changed on disk, for open editors. */
    onTouched(listener: (event: FilesTouched) => void): Unsubscribe
    /** Reads a file of a saved project for the editor. */
    read(projectId: string, path: string): Promise<FileContent>
    /** Saves over a file, unless it changed on disk after `baseMtimeMs`. */
    write(
      projectId: string,
      path: string,
      content: string,
      baseMtimeMs: number
    ): Promise<FileWriteResult>
    /** The file as of the last commit, or null when there's none to compare with. */
    original(projectId: string, path: string): Promise<string | null>
  }
  /**
   * Claude Code and Codex sessions running in this window's terminals.
   * The list arrives whenever it changes.
   */
  readonly agents: {
    onChanged(listener: (snapshot: AgentsSnapshot) => void): Unsubscribe
    /** Answers the question an agent is asking; false when it isn't asking one. */
    answer(ptyId: string, answer: AgentAnswer): Promise<boolean>
  }
  /**
   * The saved session (each project's tabs, views and open folders). The
   * page saves it as things change and the app always opens with it.
   */
  readonly session: {
    get(): Promise<SavedSession>
    save(session: Session): Promise<SavedSession>
  }
  /**
   * The model and plan limits of Claude Code and Codex, read from what they
   * write themselves. The snapshot arrives whenever it changes.
   */
  readonly usage: {
    get(): Promise<UsageSnapshot>
    onChanged(listener: (snapshot: UsageSnapshot) => void): Unsubscribe
    /** Asks the user to confirm, then sets Claude Code up to pass its limits. */
    linkClaude(): Promise<UsageLinkResult>
    /** Asks the user to confirm, then puts their own status line back. */
    unlinkClaude(): Promise<UsageLinkResult>
  }
  /**
   * New versions from the project's GitHub releases. The state arrives
   * whenever it changes.
   */
  readonly update: {
    get(): Promise<UpdateState>
    onChanged(listener: (state: UpdateState) => void): Unsubscribe
    /** Downloads the available version, checks it and gets it ready. */
    download(): Promise<void>
    /** Quits and opens the new version, once it's ready. */
    restart(): Promise<void>
    /** Opens the new version's release page, for downloading by hand. */
    openPage(): Promise<void>
  }
  /** Opens an http(s) link in the default browser. */
  openExternal(url: string): Promise<void>
  readonly clipboard: {
    /** The picture on the clipboard, scaled down for a preview, or null when there is none. */
    image(): Promise<ClipboardImage | null>
  }
  /** Commands from the app menu and its keyboard shortcuts. */
  onCommand(listener: (command: AppCommand) => void): Unsubscribe
  /**
   * Before the window closes, the main process asks the page to finish its
   * writes (unsaved editor text). The window waits for the promise, for a
   * few seconds at most.
   */
  onFlush(listener: () => Promise<void>): Unsubscribe
}

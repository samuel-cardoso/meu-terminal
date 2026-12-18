import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, nativeTheme } from 'electron'
import { spawn } from 'node-pty'
import type { AppCommand } from '@shared/commands'
import { IpcChannel } from '@shared/ipc'
import type { Settings } from '@shared/settings'
import { colors } from '@shared/theme/tokens'
import { AgentMonitor, processCwd, readProcessList } from './agents/monitor'
import { findTranscript } from './agents/transcripts'
import { FilesWatcher, nativeWatch } from './files-watcher'
import { requestFlush } from './flush'
import { readProjectFiles } from './git'
import { registerIpcHandlers } from './ipc'
import { installAppMenu } from './menu'
import { ProjectsStore } from './projects-store'
import { PtyManager } from './pty-manager'
import { hardenApp } from './security'
import { SessionStore } from './session-store'
import { SettingsStore } from './settings-store'
import { buildShellEnv, resolveShell } from './shell-env'
import { mainWindowOptions, titleBarOverlay } from './window-options'

const devServerUrl = process.env.ELECTRON_RENDERER_URL
const rendererFile = join(import.meta.dirname, '../renderer/index.html')
const appUrl = (): string => devServerUrl ?? pathToFileURL(rendererFile).href

let mainWindow: BrowserWindow | null = null
let quitting = false

const ptys = new PtyManager({
  spawn: ({ file, args, cols, rows, cwd, env }) =>
    spawn(file, args, { name: 'xterm-256color', cols, rows, cwd, env }),
  shell: resolveShell(process.env, process.platform),
  env: () => buildShellEnv(process.env, { appVersion: app.getVersion() }),
  defaultCwd: homedir,
  onData: (ownerId, id, data) => {
    sendTo(ownerId, IpcChannel.PtyData, { id, data })
  },
  onExit: (ownerId, id, exitCode) => {
    sendTo(ownerId, IpcChannel.PtyExit, { id, exitCode })
  }
})

const files = new FilesWatcher({
  read: (projectId, root) => readProjectFiles(projectId, root),
  watch: nativeWatch(process.platform),
  send: (ownerId, snapshot) => {
    sendTo(ownerId, IpcChannel.FilesChanged, snapshot)
  },
  touched: (ownerId, event) => {
    sendTo(ownerId, IpcChannel.FilesTouched, event)
  }
})

const agents = new AgentMonitor({
  shells: () => ptys.shells(),
  processes: readProcessList,
  processCwd,
  findTranscript: (kind, cwd, since) => findTranscript(kind, homedir(), cwd, since),
  write: (ownerId, id, data) => {
    ptys.write(ownerId, id, data)
  },
  send: (ownerId, snapshot) => {
    sendTo(ownerId, IpcChannel.AgentsChanged, snapshot)
  }
})

/** How often terminals are checked for agents. */
const AGENTS_INTERVAL_MS = 1500

function sendTo(webContentsId: number, channel: string, payload: unknown): void {
  const window = BrowserWindow.getAllWindows().find(
    (candidate) => candidate.webContents.id === webContentsId
  )
  if (window && !window.webContents.isDestroyed()) window.webContents.send(channel, payload)
}

function sendCommand(window: BrowserWindow, command: AppCommand): void {
  window.webContents.send(IpcChannel.AppCommand, command)
}

function createMainWindow(settings: Settings): BrowserWindow {
  const preload = join(import.meta.dirname, '../preload/index.js')
  const window = new BrowserWindow(mainWindowOptions(settings.theme, process.platform, preload))
  const ownerId = window.webContents.id

  // A reload or a closed window leaves its shells without a screen: end them.
  window.webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) {
      ptys.killOwnedBy(ownerId)
      files.closeOwnedBy(ownerId)
      agents.forgetOwner(ownerId)
    }
  })
  window.webContents.once('destroyed', () => {
    ptys.killOwnedBy(ownerId)
    files.closeOwnedBy(ownerId)
    agents.forgetOwner(ownerId)
  })

  // Let the page save editor text before the window (or the app) closes.
  let flushed = false
  window.on('close', (event) => {
    if (flushed || window.webContents.isDestroyed()) return
    event.preventDefault()
    void requestFlush(window.webContents).finally(() => {
      flushed = true
      // A close stopped during quit cancels the quit, so start it again.
      if (quitting) app.quit()
      else window.close()
    })
  })

  window.once('ready-to-show', () => {
    window.show()
  })
  window.on('closed', () => {
    mainWindow = null
  })

  if (devServerUrl) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(rendererFile)
  }
  return window
}

function applyTheme(settings: Settings): void {
  nativeTheme.themeSource = settings.theme
  if (!mainWindow) return
  mainWindow.setBackgroundColor(colors[settings.theme].window)
  if (process.platform !== 'darwin') {
    mainWindow.setTitleBarOverlay(titleBarOverlay(settings.theme))
  }
}

async function main(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit()
    return
  }

  hardenApp(appUrl)
  await app.whenReady()

  const store = new SettingsStore(join(app.getPath('userData'), 'settings.json'))
  const settings = await store.load()
  nativeTheme.themeSource = settings.theme

  const projects = new ProjectsStore(join(app.getPath('userData'), 'projects.json'))
  await projects.load()
  const session = new SessionStore(join(app.getPath('userData'), 'session.json'))
  await session.load()

  registerIpcHandlers({
    agents,
    store,
    projects,
    session,
    ptys,
    files,
    homeDir: homedir(),
    getAppUrl: appUrl,
    onSettingsChanged: applyTheme
  })
  installAppMenu(
    // Electron's own static getters return real windows; the rule can't see that.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
    () => BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null,
    sendCommand
  )
  mainWindow = createMainWindow(settings)
  const agentsTimer = setInterval(() => {
    void agents.tick().catch(() => undefined)
  }, AGENTS_INTERVAL_MS)

  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow(store.current)
    }
  })

  // Let the last settings and project list writes land before the app exits.
  let writesDone = false
  app.on('before-quit', (event) => {
    quitting = true
    clearInterval(agentsTimer)
    ptys.killAll()
    files.closeAll()
    if (writesDone) return
    event.preventDefault()
    void Promise.all([store.whenIdle(), projects.whenIdle(), session.whenIdle()]).finally(() => {
      writesDone = true
      app.quit()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

void main()

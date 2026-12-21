import { mkdir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, nativeTheme, shell } from 'electron'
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
import { installAppMenu, menuLocale } from './menu'
import { ProjectsStore } from './projects-store'
import { PtyManager } from './pty-manager'
import { hardenApp } from './security'
import { SessionStore } from './session-store'
import { SettingsStore } from './settings-store'
import { buildShellEnv, resolveShell } from './shell-env'
import { isZsh, writeZshIntegration, zshIntegrationEnv } from './shell-integration'
import { checkFromMenu } from './update-dialogs'
import { updateControls } from './update-controls'
import { electronUpdaterDeps } from './update-deps'
import {
  appBundleOf,
  applyStagedBundle,
  cleanUpAfterUpdate,
  scheduleUpdateChecks,
  Updater
} from './updater'
import { claudeConfigDir, ClaudeUsageReader } from './usage/claude'
import { ClaudeBridge } from './usage/claude-bridge'
import { readCodexUsage } from './usage/codex'
import { usageControls } from './usage/controls'
import { UsageMonitor } from './usage/monitor'
import { mainWindowOptions, titleBarOverlay } from './window-options'

const devServerUrl = process.env.ELECTRON_RENDERER_URL
const rendererFile = join(import.meta.dirname, '../renderer/index.html')
const appUrl = (): string => devServerUrl ?? pathToFileURL(rendererFile).href

/** Where Claude Code's status line bridge leaves its latest details. */
const statusDir = (): string => join(app.getPath('userData'), 'agent-status')

const shellCommand = resolveShell(process.env, process.platform)
/** Where zsh finds Meu Terminal's startup files; null when they couldn't be written. */
let zshDir: string | null = null
let shellSuggestions = (): boolean => true

function shellEnv(): Record<string, string> {
  const env = buildShellEnv(process.env, { appVersion: app.getVersion(), statusDir: statusDir() })
  if (zshDir === null || !isZsh(shellCommand.file)) return env
  return zshIntegrationEnv(env, { dir: zshDir, suggestions: shellSuggestions() })
}

let mainWindow: BrowserWindow | null = null
let quitting = false
/** Windows, by id, whose page already finished its writes (editor text, session) before closing. */
const flushedWindows = new Set<number>()

const ptys = new PtyManager({
  spawn: ({ file, args, cols, rows, cwd, env }) =>
    spawn(file, args, { name: 'xterm-256color', cols, rows, cwd, env }),
  shell: shellCommand,
  env: shellEnv,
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
  realPath: (path) => realpath(path).catch(() => null),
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
/** How often the model and plan limits are read again. */
const USAGE_INTERVAL_MS = 5000
/** The first look for a new version waits for the app to settle; then one every few hours. */
const UPDATE_SCHEDULE = {
  firstMs: 15_000,
  everyMs: 6 * 60 * 60 * 1000,
  // A release's Mac files go up some minutes after it's published.
  preparingMs: 10 * 60 * 1000
}

function sendToAll(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.webContents.isDestroyed()) window.webContents.send(channel, payload)
  }
}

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

  // Let the page save editor text and the session before the window (or the app) closes.
  window.on('close', (event) => {
    if (flushedWindows.has(window.id) || window.webContents.isDestroyed()) return
    event.preventDefault()
    void requestFlush(window.webContents).finally(() => {
      flushedWindows.add(window.id)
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

/** A path as shown to people, with ~ for the home folder. */
function shownPath(path: string): string {
  const home = homedir()
  return path === home || path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path
}

/** The window's theme source: the saved theme, or the Mac's while following it. */
const themeSourceOf = (settings: Settings): 'system' | Settings['theme'] =>
  settings.themeFollowsSystem ? 'system' : settings.theme

function applyTheme(settings: Settings): void {
  nativeTheme.themeSource = themeSourceOf(settings)
  if (!mainWindow) return
  mainWindow.setBackgroundColor(colors[settings.theme].window)
  if (process.platform !== 'darwin') {
    mainWindow.setTitleBarOverlay(titleBarOverlay(settings.theme))
  }
}

/**
 * A packaged app carries the tilde icon in its bundle. Run from source, the Dock
 * would show Electron's own, so point it at the same picture.
 */
function showDevelopmentIcon(): void {
  if (app.isPackaged || process.platform !== 'darwin') return
  app.dock?.setIcon(join(app.getAppPath(), 'build/icon.png'))
}

async function main(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit()
    return
  }

  hardenApp(appUrl)
  await app.whenReady()
  showDevelopmentIcon()

  const store = new SettingsStore(join(app.getPath('userData'), 'settings.json'))
  let settings = await store.load()
  nativeTheme.themeSource = themeSourceOf(settings)
  if (settings.themeFollowsSystem) {
    // Open in the Mac's appearance; the page keeps following it from there.
    const theme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
    if (theme !== settings.theme) settings = await store.update({ theme }).catch(() => settings)
  }

  shellSuggestions = () => store.current.shellSuggestions
  if (isZsh(shellCommand.file)) {
    const dir = join(app.getPath('userData'), 'shell-integration', 'zsh')
    // Without the files, zsh simply starts as it always did.
    zshDir = await writeZshIntegration(dir).then(
      () => dir,
      () => null
    )
  }

  const projects = new ProjectsStore(join(app.getPath('userData'), 'projects.json'))
  await projects.load()
  const session = new SessionStore(join(app.getPath('userData'), 'session.json'))
  await session.load()

  await mkdir(statusDir(), { recursive: true }).catch(() => undefined)
  const claudeDir = claudeConfigDir(homedir(), process.env)
  const claude = new ClaudeUsageReader({ statusDir: statusDir(), configDir: claudeDir })
  const bridge = new ClaudeBridge({
    binDir: join(app.getPath('userData'), 'bin'),
    dataDir: app.getPath('userData'),
    configDir: claudeDir
  })
  const usage = new UsageMonitor({
    readClaude: () => claude.read(),
    readCodex: () => readCodexUsage(homedir(), process.env),
    isClaudeLinked: () => bridge.isLinked(),
    send: (snapshot) => {
      sendToAll(IpcChannel.UsageChanged, snapshot)
    }
  })
  void usage.tick()

  // Only a packaged Mac app replaces itself. Run from source there's no update to look for.
  const bundle = app.isPackaged ? appBundleOf(process.execPath, process.platform) : null
  if (bundle) void cleanUpAfterUpdate(bundle)
  const updater = app.isPackaged
    ? new Updater({
        ...electronUpdaterDeps(app.getVersion()),
        currentVersion: app.getVersion(),
        arch: process.arch,
        bundle,
        send: (state) => {
          sendToAll(IpcChannel.UpdateChanged, state)
        },
        log: (message, error) => {
          console.error(message, error)
        }
      })
    : null
  const updateChecks = updater ? scheduleUpdateChecks(() => updater.check(), UPDATE_SCHEDULE) : null
  /** Set when the person asks to restart into the new version. */
  let relaunchAfterUpdate = false
  const openExternal = (url: string): Promise<void> => shell.openExternal(url)

  registerIpcHandlers({
    agents,
    usage: usageControls({
      monitor: usage,
      bridge,
      locale: () => menuLocale(app.getPreferredSystemLanguages()),
      shownSettingsPath: shownPath(bridge.settingsPath)
    }),
    update: updateControls(updater, {
      restart: () => {
        relaunchAfterUpdate = true
        app.quit()
      },
      openExternal
    }),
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
    sendCommand,
    updater
      ? () => {
          void checkFromMenu({
            updater,
            check: updateChecks ? updateChecks.checkNow : () => updater.check(),
            currentVersion: app.getVersion(),
            locale: menuLocale(app.getPreferredSystemLanguages()),
            openPage: (url) => {
              void openExternal(url)
            }
          })
        }
      : undefined
  )
  mainWindow = createMainWindow(settings)
  const agentsTimer = setInterval(() => {
    void agents.tick().catch(() => undefined)
  }, AGENTS_INTERVAL_MS)
  const usageTimer = setInterval(() => {
    void usage.tick()
  }, USAGE_INTERVAL_MS)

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

  // Before the app exits: the page saves editor text and the session while
  // the shells still run (so each one's folder can be read), then the shells
  // end and the last settings, project list and session writes land.
  let writesDone = false
  app.on('before-quit', (event) => {
    quitting = true
    clearInterval(agentsTimer)
    clearInterval(usageTimer)
    updateChecks?.stop()
    if (writesDone) {
      ptys.killAll()
      files.closeAll()
      // A checked new version goes in place last, once nothing else needs the old one.
      if (bundle && updater?.isReady && applyStagedBundle(bundle) && relaunchAfterUpdate) {
        app.relaunch()
      }
      return
    }
    event.preventDefault()
    const pages = BrowserWindow.getAllWindows().filter(
      (window) => !flushedWindows.has(window.id) && !window.webContents.isDestroyed()
    )
    void Promise.all(
      pages.map((window) =>
        requestFlush(window.webContents).finally(() => {
          flushedWindows.add(window.id)
        })
      )
    )
      .then(() => {
        ptys.killAll()
        files.closeAll()
        return Promise.all([store.whenIdle(), projects.whenIdle(), session.whenIdle()])
      })
      .finally(() => {
        writesDone = true
        app.quit()
      })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

void main()

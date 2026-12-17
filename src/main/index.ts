import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, nativeTheme } from 'electron'
import type { Settings } from '@shared/settings'
import { colors } from '@shared/theme/tokens'
import { registerIpcHandlers } from './ipc'
import { hardenApp } from './security'
import { SettingsStore } from './settings-store'
import { mainWindowOptions, titleBarOverlay } from './window-options'

const devServerUrl = process.env.ELECTRON_RENDERER_URL
const rendererFile = join(import.meta.dirname, '../renderer/index.html')
const appUrl = (): string => devServerUrl ?? pathToFileURL(rendererFile).href

let mainWindow: BrowserWindow | null = null

function createMainWindow(settings: Settings): BrowserWindow {
  const preload = join(import.meta.dirname, '../preload/index.js')
  const window = new BrowserWindow(mainWindowOptions(settings.theme, process.platform, preload))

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

  registerIpcHandlers({ store, getAppUrl: appUrl, onSettingsChanged: applyTheme })
  mainWindow = createMainWindow(settings)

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

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

void main()

import type { BrowserWindowConstructorOptions } from 'electron'
import type { Theme } from '@shared/settings'
import { colors, layout } from '@shared/theme/tokens'

export type MainWindowPlatform = NodeJS.Platform

/**
 * Builds the main window options. Kept free of Electron runtime calls so
 * it can be unit tested.
 *
 * - The window is opaque: no vibrancy, no transparency, no blur.
 * - The system title bar is hidden and the app draws its own, like the
 *   prototype. On macOS the traffic lights stay, centered in our 40px bar;
 *   elsewhere the native window buttons are drawn as an overlay.
 */
export function mainWindowOptions(
  theme: Theme,
  platform: MainWindowPlatform,
  preloadPath: string
): BrowserWindowConstructorOptions {
  const palette = colors[theme]
  const options: BrowserWindowConstructorOptions = {
    width: 1280,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: 'Meu Terminal',
    backgroundColor: palette.window,
    transparent: false,
    titleBarStyle: platform === 'darwin' ? 'hiddenInset' : 'hidden',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false
    }
  }

  if (platform === 'darwin') {
    options.trafficLightPosition = { x: 14, y: Math.round((layout.titleBarHeight - 14) / 2) }
  } else {
    options.titleBarOverlay = titleBarOverlay(theme)
  }

  return options
}

export function titleBarOverlay(theme: Theme): {
  color: string
  symbolColor: string
  height: number
} {
  const palette = colors[theme]
  return {
    color: palette.titleBar,
    symbolColor: palette.textSecondary,
    height: layout.titleBarHeight
  }
}

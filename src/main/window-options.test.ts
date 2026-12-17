import { describe, expect, it } from 'vitest'
import { colors, layout } from '@shared/theme/tokens'
import { mainWindowOptions } from './window-options'

describe('mainWindowOptions', () => {
  it('locks down the renderer', () => {
    const { webPreferences } = mainWindowOptions('dark', 'darwin', '/preload.js')
    expect(webPreferences).toMatchObject({
      preload: '/preload.js',
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true
    })
  })

  it('is opaque and paints the theme background before the page loads', () => {
    const options = mainWindowOptions('light', 'darwin', '/preload.js')
    expect(options.transparent).toBe(false)
    expect(options.vibrancy).toBeUndefined()
    expect(options.backgroundColor).toBe(colors.light.window)
  })

  it('keeps the macOS traffic lights inside the title bar', () => {
    const options = mainWindowOptions('dark', 'darwin', '/preload.js')
    expect(options.titleBarStyle).toBe('hiddenInset')
    expect(options.trafficLightPosition?.y).toBeLessThan(layout.titleBarHeight)
    expect(options.titleBarOverlay).toBeUndefined()
  })

  it('draws native window buttons as an overlay on other platforms', () => {
    const options = mainWindowOptions('dark', 'linux', '/preload.js')
    expect(options.titleBarStyle).toBe('hidden')
    expect(options.titleBarOverlay).toMatchObject({
      color: colors.dark.titleBar,
      height: layout.titleBarHeight
    })
  })
})

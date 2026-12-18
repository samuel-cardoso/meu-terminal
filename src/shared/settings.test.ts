import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  applySettingsPatch,
  clampTerminalFontSize,
  parseSettings,
  parseSettingsPatch
} from './settings'

describe('parseSettings', () => {
  it('returns the defaults for anything that is not an object', () => {
    for (const input of [undefined, null, 42, 'dark', [], true]) {
      expect(parseSettings(input)).toEqual(DEFAULT_SETTINGS)
    }
  })

  it('keeps valid values', () => {
    expect(parseSettings({ version: 1, theme: 'light' }).theme).toBe('light')
  })

  it('keeps a valid font size and rejects one out of range', () => {
    expect(parseSettings({ terminalFontSize: 20 }).terminalFontSize).toBe(20)
    expect(parseSettings({ terminalFontSize: 40 }).terminalFontSize).toBe(16)
    expect(parseSettings({ terminalFontSize: 15.5 }).terminalFontSize).toBe(16)
  })

  it('remembers whether the project list is open', () => {
    expect(parseSettings({}).sidebarOpen).toBe(true)
    expect(parseSettings({ sidebarOpen: false }).sidebarOpen).toBe(false)
    expect(parseSettings({ sidebarOpen: 'no' }).sidebarOpen).toBe(true)
    expect(parseSettingsPatch({ sidebarOpen: false })).toEqual({ sidebarOpen: false })
    expect(parseSettingsPatch({ sidebarOpen: 0 })).toBeNull()
    expect(parseSettings({}).filesOpen).toBe(true)
    expect(parseSettings({ filesOpen: false }).filesOpen).toBe(false)
    expect(parseSettingsPatch({ filesOpen: false })).toEqual({ filesOpen: false })
    expect(parseSettingsPatch({ filesOpen: 'yes' })).toBeNull()
  })

  it('keeps how changes are shown', () => {
    expect(parseSettings({}).diffLayout).toBe('unified')
    expect(parseSettings({ diffLayout: 'split' }).diffLayout).toBe('split')
    expect(parseSettings({ diffLayout: 'sideways' }).diffLayout).toBe('unified')
    expect(parseSettingsPatch({ diffLayout: 'split' })).toEqual({ diffLayout: 'split' })
    expect(parseSettingsPatch({ diffLayout: 1 })).toBeNull()
  })

  it('remembers how wide the file panel is, within its limits', () => {
    expect(parseSettings({}).filesWidth).toBe(320)
    expect(parseSettings({ filesWidth: 480 }).filesWidth).toBe(480)
    expect(parseSettings({ filesWidth: 100 }).filesWidth).toBe(320)
    expect(parseSettings({ filesWidth: 2000 }).filesWidth).toBe(320)
    expect(parseSettings({ filesWidth: 300.5 }).filesWidth).toBe(320)
    expect(parseSettingsPatch({ filesWidth: 600 })).toEqual({ filesWidth: 600 })
    expect(parseSettingsPatch({ filesWidth: '600' })).toBeNull()
  })

  it('keeps a project list width and a split share only inside their limits', () => {
    expect(parseSettings({}).sidebarWidth).toBe(300)
    expect(parseSettings({ sidebarWidth: 420 }).sidebarWidth).toBe(420)
    expect(parseSettings({ sidebarWidth: 120 }).sidebarWidth).toBe(300)
    expect(parseSettings({ sidebarWidth: 250.5 }).sidebarWidth).toBe(300)
    expect(parseSettings({}).splitRatio).toBe(0.5)
    expect(parseSettings({ splitRatio: 0.3 }).splitRatio).toBe(0.3)
    expect(parseSettings({ splitRatio: 0.95 }).splitRatio).toBe(0.5)
    expect(parseSettingsPatch({ splitRatio: 0.7 })).toEqual({ splitRatio: 0.7 })
    expect(parseSettingsPatch({ splitRatio: Number.NaN })).toBeNull()
    expect(parseSettingsPatch({ sidebarWidth: '400' })).toBeNull()
  })

  it('starts with a thin bar cursor and JetBrains Mono', () => {
    const settings = parseSettings({})
    expect(settings.cursorStyle).toBe('bar')
    expect(settings.cursorBlink).toBe(false)
    expect(settings.fontFamily).toBe('jetbrains-mono')
    expect(settings.lineSpacing).toBe('normal')
    expect(settings.themeFollowsSystem).toBe(false)
  })

  it('keeps the look picked in Settings and drops anything unknown', () => {
    const settings = parseSettings({
      cursorStyle: 'block',
      cursorBlink: true,
      fontFamily: 'menlo',
      lineSpacing: 'compact',
      themeFollowsSystem: true
    })
    expect(settings).toMatchObject({
      cursorStyle: 'block',
      cursorBlink: true,
      fontFamily: 'menlo',
      lineSpacing: 'compact',
      themeFollowsSystem: true
    })
    expect(parseSettings({ fontFamily: 'Comic Sans' }).fontFamily).toBe('jetbrains-mono')
    expect(parseSettings({ cursorStyle: 'beam' }).cursorStyle).toBe('bar')
    expect(parseSettingsPatch({ fontFamily: 'fira-code', cursorStyle: 'underline' })).toEqual({
      fontFamily: 'fira-code',
      cursorStyle: 'underline'
    })
    expect(parseSettingsPatch({ fontFamily: "x'; }" })).toBeNull()
    expect(parseSettingsPatch({ cursorBlink: 'yes' })).toBeNull()
    expect(parseSettingsPatch({ lineSpacing: 2 })).toBeNull()
  })

  it('falls back per field and drops unknown keys', () => {
    const parsed = parseSettings({ theme: 'sepia', extra: true })
    expect(parsed).toEqual(DEFAULT_SETTINGS)
    expect(parsed).not.toHaveProperty('extra')
  })
})

describe('parseSettingsPatch', () => {
  it('accepts a known field with a valid value', () => {
    expect(parseSettingsPatch({ theme: 'light' })).toEqual({ theme: 'light' })
  })

  it('rejects invalid values, unknown keys and non-objects', () => {
    expect(parseSettingsPatch({ theme: 'sepia' })).toBeNull()
    expect(parseSettingsPatch({ terminalFontSize: 12 })).toBeNull()
    expect(parseSettingsPatch({ version: 2 })).toBeNull()
    expect(parseSettingsPatch({ toString: 'x' })).toBeNull()
    expect(parseSettingsPatch('light')).toBeNull()
    expect(parseSettingsPatch(null)).toBeNull()
  })
})

describe('applySettingsPatch', () => {
  it('returns new settings without mutating the old ones', () => {
    const before = parseSettings({})
    const after = applySettingsPatch(before, { theme: 'light' })
    expect(after.theme).toBe('light')
    expect(before.theme).toBe('dark')
  })
})

describe('clampTerminalFontSize', () => {
  it('keeps the size between 13 and 22 px', () => {
    expect(clampTerminalFontSize(10)).toBe(13)
    expect(clampTerminalFontSize(30)).toBe(22)
    expect(clampTerminalFontSize(17)).toBe(17)
  })
})

import { describe, expect, it } from 'vitest'
import { COMMAND_KEYS, isAppCommand, platformAccelerator, shortcutLabel } from './commands'

describe('platformAccelerator', () => {
  it('keeps Mac shortcuts as they are', () => {
    expect(platformAccelerator('CmdOrCtrl+R', true)).toBe('CmdOrCtrl+R')
  })

  it('adds Shift to letter shortcuts off the Mac', () => {
    expect(platformAccelerator('CmdOrCtrl+R', false)).toBe('Ctrl+Shift+R')
    expect(platformAccelerator('CmdOrCtrl+Shift+R', false)).toBe('Ctrl+Alt+Shift+R')
    expect(platformAccelerator('CmdOrCtrl+1', false)).toBe('CmdOrCtrl+1')
  })
})

describe('shortcutLabel', () => {
  it('writes Mac shortcuts with symbols in the usual order', () => {
    expect(shortcutLabel('CmdOrCtrl+Alt+S', true)).toBe('⌥⌘S')
    expect(shortcutLabel('CmdOrCtrl+Shift+]', true)).toBe('⇧⌘]')
    expect(shortcutLabel('CmdOrCtrl+-', true)).toBe('⌘−')
    expect(shortcutLabel('Ctrl+Tab', true)).toBe('⌃ Tab')
  })

  it('spells shortcuts out elsewhere', () => {
    expect(shortcutLabel('CmdOrCtrl+K', false)).toBe('Ctrl+Shift+K')
    expect(shortcutLabel('CmdOrCtrl+Alt+S', false)).toBe('Ctrl+Alt+S')
  })

  it('gives the palette its key', () => {
    expect(COMMAND_KEYS['palette.open']).toBe('CmdOrCtrl+K')
    expect(isAppCommand('palette.open')).toBe(true)
    // Saving the session by hand is gone: it saves by itself.
    expect(isAppCommand('session.save')).toBe(false)
    expect(isAppCommand('projects.quickOpen')).toBe(false)
  })
})

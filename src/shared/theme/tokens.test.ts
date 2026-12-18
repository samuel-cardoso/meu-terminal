import { describe, expect, it } from 'vitest'
import { THEMES } from '../settings'
import { contrastRatio } from './contrast'
import {
  colors,
  PROJECT_COLORS,
  projectColors,
  syntaxColors,
  terminalColors,
  type ColorTokens,
  type TerminalColorTokens
} from './tokens'

const AA_TEXT = 4.5
const AA_NON_TEXT = 3

const textColors: (keyof ColorTokens)[] = ['text', 'textSecondary', 'textMuted']
const statusColors: (keyof ColorTokens)[] = ['accent', 'success', 'warning', 'danger']
const surfaces: (keyof ColorTokens)[] = [
  'window',
  'titleBar',
  'sidebar',
  'selected',
  'surface',
  'control',
  'controlHover'
]

describe.each(THEMES)('%s theme tokens', (theme) => {
  const palette = colors[theme]

  it('uses only opaque #RRGGBB colors', () => {
    for (const value of Object.values(palette)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/)
    }
  })

  it('never uses pure black or pure white', () => {
    for (const value of Object.values(palette)) {
      expect(['#000000', '#FFFFFF']).not.toContain(value)
    }
  })

  it.each(textColors.flatMap((fg) => surfaces.map((bg) => [fg, bg] as const)))(
    '%s on %s reaches WCAG AA',
    (fg, bg) => {
      expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(AA_TEXT)
    }
  )

  it.each(statusColors)('%s is readable as text on the window', (fg) => {
    expect(contrastRatio(palette[fg], palette.window)).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('keeps text on the accent readable', () => {
    expect(contrastRatio(palette.onAccent, palette.accent)).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('makes the focus ring visible on every surface', () => {
    for (const bg of surfaces) {
      expect(contrastRatio(palette.focusRing, palette[bg])).toBeGreaterThanOrEqual(AA_NON_TEXT)
    }
  })
})

it('defines the same tokens in both themes', () => {
  expect(Object.keys(colors.light).sort()).toEqual(Object.keys(colors.dark).sort())
})

const ansiText: (keyof TerminalColorTokens)[] = [
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  'brightBlack',
  'brightRed',
  'brightGreen',
  'brightYellow',
  'brightBlue',
  'brightMagenta',
  'brightCyan',
  'brightWhite'
]

describe.each(THEMES)('%s terminal colors', (theme) => {
  const palette = terminalColors[theme]

  it('uses only opaque colors, never pure black or white', () => {
    for (const value of Object.values(palette)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/)
      expect(['#000000', '#FFFFFF']).not.toContain(value)
    }
  })

  it.each(['foreground', ...ansiText] as const)('%s is readable on the background', (fg) => {
    expect(contrastRatio(palette[fg], palette.background)).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('makes the cursor and the text under it easy to see', () => {
    expect(contrastRatio(palette.cursor, palette.background)).toBeGreaterThanOrEqual(AA_NON_TEXT)
    expect(contrastRatio(palette.cursorAccent, palette.cursor)).toBeGreaterThanOrEqual(AA_NON_TEXT)
  })

  it('keeps selected text readable', () => {
    expect(
      contrastRatio(palette.selectionForeground, palette.selectionBackground)
    ).toBeGreaterThanOrEqual(AA_TEXT)
  })
})

describe.each(THEMES)('%s project colors', (theme) => {
  it.each(PROJECT_COLORS)('%s stands out on the window and the sidebar', (name) => {
    const color = projectColors[name][theme]
    expect(color).toMatch(/^#[0-9A-F]{6}$/)
    expect(contrastRatio(color, colors[theme].window)).toBeGreaterThanOrEqual(AA_NON_TEXT)
    expect(contrastRatio(color, colors[theme].sidebar)).toBeGreaterThanOrEqual(AA_NON_TEXT)
  })

  it.each(PROJECT_COLORS)('%s keeps window-colored text readable on top', (name) => {
    // Toggles fill their chosen option with the project color.
    expect(contrastRatio(colors[theme].window, projectColors[name][theme])).toBeGreaterThanOrEqual(
      AA_TEXT
    )
  })
})

describe.each(THEMES)('%s syntax colors', (theme) => {
  it('keeps every color readable on the editor background', () => {
    for (const value of Object.values(syntaxColors[theme])) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/)
      expect(contrastRatio(value, colors[theme].window)).toBeGreaterThanOrEqual(AA_TEXT)
    }
  })
})

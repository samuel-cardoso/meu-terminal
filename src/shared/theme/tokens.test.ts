import { describe, expect, it } from 'vitest'
import { THEMES } from '../settings'
import { contrastRatio } from './contrast'
import { colors, type ColorTokens } from './tokens'

const AA_TEXT = 4.5
const AA_NON_TEXT = 3

const textColors: (keyof ColorTokens)[] = ['text', 'textSecondary', 'textMuted']
const statusColors: (keyof ColorTokens)[] = ['accent', 'success', 'warning', 'danger']
const surfaces: (keyof ColorTokens)[] = [
  'window',
  'titleBar',
  'sidebar',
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

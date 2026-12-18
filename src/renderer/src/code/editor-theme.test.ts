import { describe, expect, it } from 'vitest'
import { THEMES } from '@shared/settings'
import { contrastRatio } from '@shared/theme/contrast'
import { syntaxColors } from '@shared/theme/tokens'
import { diffBackgrounds, editorTheme, editorThemeName } from './editor-theme'

describe.each(THEMES)('%s editor theme', (theme) => {
  it('paints the cursor in the project color', () => {
    expect(editorTheme(theme, '#6EA8FE').colors['editorCursor.foreground']).toBe('#6EA8FE')
  })

  it('uses only opaque colors', () => {
    for (const value of Object.values(editorTheme(theme, '#6EA8FE').colors)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/)
    }
  })

  it('keeps code readable on added and removed lines', () => {
    const { addedLine, removedLine, addedWord, removedWord } = diffBackgrounds(theme)
    for (const color of Object.values(syntaxColors[theme])) {
      for (const line of [addedLine, removedLine]) {
        expect(contrastRatio(color, line)).toBeGreaterThanOrEqual(4.5)
      }
      // Changed words are short spans inside a changed line.
      for (const word of [addedWord, removedWord]) {
        expect(contrastRatio(color, word)).toBeGreaterThanOrEqual(3.5)
      }
    }
  })
})

it('names a theme after its colors', () => {
  expect(editorThemeName('dark', '#6EA8FE')).toBe('meu-dark-6ea8fe')
})

import { describe, expect, it } from 'vitest'
import { colors } from '@shared/theme/tokens'
import { applyTheme, themeCssVariables } from './apply-theme'

describe('themeCssVariables', () => {
  it('maps every color token to a kebab-case variable', () => {
    const vars = themeCssVariables('dark')
    expect(vars['--color-text-muted']).toBe(colors.dark.textMuted)
    expect(Object.keys(vars)).toHaveLength(Object.keys(colors.dark).length)
  })
})

describe('applyTheme', () => {
  it('sets the variables, the data attribute and the color scheme', () => {
    const root = document.createElement('html')
    applyTheme('light', root)
    expect(root.dataset.theme).toBe('light')
    expect(root.style.colorScheme).toBe('light')
    expect(root.style.getPropertyValue('--color-window')).toBe(colors.light.window)
    expect(root.style.getPropertyValue('--title-bar-height')).toBe('40px')
  })
})

import { describe, expect, it } from 'vitest'
import { colors, projectColors } from '@shared/theme/tokens'
import { applyTheme, themeCssVariables } from './apply-theme'

describe('themeCssVariables', () => {
  it('maps every color token to a kebab-case variable', () => {
    const vars = themeCssVariables('dark')
    expect(vars['--color-text-muted']).toBe(colors.dark.textMuted)
    const colorVars = Object.keys(vars).filter((name) => name.startsWith('--color-'))
    expect(colorVars).toHaveLength(Object.keys(colors.dark).length)
  })

  it('gives each project color its variant for the theme', () => {
    expect(themeCssVariables('dark')['--project-teal']).toBe(projectColors.teal.dark)
    expect(themeCssVariables('light')['--project-teal']).toBe(projectColors.teal.light)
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

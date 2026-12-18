import type { Settings, Theme } from '@shared/settings'
import { fontStack } from '@shared/theme/fonts'
import {
  colors,
  layout,
  motion,
  projectColors,
  radius,
  space,
  typography
} from '@shared/theme/tokens'

const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/** CSS custom properties that don't change with the theme. */
export function staticCssVariables(): Record<string, string> {
  const vars: Record<string, string> = {
    '--font-family': typography.fontFamily,
    '--font-weight-regular': String(typography.fontWeight.regular),
    '--font-weight-semibold': String(typography.fontWeight.semibold),
    '--font-weight-bold': String(typography.fontWeight.bold),
    '--line-height': String(typography.lineHeight),
    '--letter-spacing': typography.letterSpacing,
    '--title-bar-height': `${layout.titleBarHeight}px`,
    '--duration-fast': motion.durationFast,
    '--easing': motion.easing
  }
  for (const [key, value] of Object.entries(typography.fontSize))
    vars[`--font-size-${key}`] = `${value}px`
  for (const [key, value] of Object.entries(space)) vars[`--space-${key}`] = `${value}px`
  for (const [key, value] of Object.entries(radius)) vars[`--radius-${key}`] = `${value}px`
  return vars
}

/** CSS custom properties for one theme, e.g. `--color-text-muted`. */
export function themeCssVariables(theme: Theme): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [key, value] of Object.entries(colors[theme]) as [string, string][])
    vars[`--color-${kebab(key)}`] = value
  for (const [name, variants] of Object.entries(projectColors))
    vars[`--project-${name}`] = variants[theme]
  return vars
}

/**
 * Applies the theme to the document. The tokens file is the single source
 * of truth; CSS only ever reads the variables set here.
 */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  const vars = { ...staticCssVariables(), ...themeCssVariables(theme) }
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value)
  root.dataset.theme = theme
  root.style.colorScheme = theme
}

/** Applies the theme and the font picked in Settings. */
export function applyAppearance(
  settings: Pick<Settings, 'theme' | 'fontFamily'>,
  root: HTMLElement = document.documentElement
): void {
  applyTheme(settings.theme, root)
  root.style.setProperty('--font-family', fontStack(settings.fontFamily))
}

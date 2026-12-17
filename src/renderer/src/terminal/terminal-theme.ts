import type { ITheme } from '@xterm/xterm'
import type { Theme } from '@shared/settings'
import { terminalColors, typography } from '@shared/theme/tokens'

/** xterm.js colors for a theme, straight from the design tokens. */
export function xtermTheme(theme: Theme): ITheme {
  return { ...terminalColors[theme] }
}

/** xterm takes letter spacing in pixels, so it follows the font size. */
export function letterSpacingFor(fontSize: number): number {
  return Math.round(fontSize * typography.terminalLetterSpacingEm * 10) / 10
}

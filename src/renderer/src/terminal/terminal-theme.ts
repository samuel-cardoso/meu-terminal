import type { ITheme } from '@xterm/xterm'
import type { Theme } from '@shared/settings'
import { terminalColors, typography } from '@shared/theme/tokens'

/**
 * xterm.js colors for a theme, straight from the design tokens. A project
 * paints the cursor in its own color.
 */
export function xtermTheme(theme: Theme, cursor?: string): ITheme {
  const colors = terminalColors[theme]
  return cursor ? { ...colors, cursor } : { ...colors }
}

/** xterm takes letter spacing in pixels, so it follows the font size. */
export function letterSpacingFor(fontSize: number): number {
  return Math.round(fontSize * typography.terminalLetterSpacingEm * 10) / 10
}

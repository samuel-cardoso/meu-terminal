import type { ITheme } from '@xterm/xterm'
import type { Theme } from '@shared/settings'
import { terminalColors } from '@shared/theme/tokens'

/** xterm.js colors for a theme, straight from the design tokens. */
export function xtermTheme(theme: Theme): ITheme {
  return { ...terminalColors[theme] }
}

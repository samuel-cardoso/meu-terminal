/**
 * Fonts the window can use. JetBrains Mono comes with the app; the others
 * show in Settings only when the Mac has them, and every stack falls back
 * to JetBrains Mono so a missing font never leaves a proportional one.
 */
export const FONT_FAMILIES = [
  'jetbrains-mono',
  'sf-mono',
  'menlo',
  'monaco',
  'fira-code',
  'cascadia-code',
  'source-code-pro',
  'ibm-plex-mono',
  'hack',
  'roboto-mono',
  'ubuntu-mono'
] as const

export type FontFamily = (typeof FONT_FAMILIES)[number]

const BUNDLED = "'JetBrains Mono Variable', 'JetBrains Mono'"

/** Each font's name as people know it, which is also its CSS family name. */
export const FONT_NAMES: Readonly<Record<FontFamily, string>> = {
  'jetbrains-mono': 'JetBrains Mono',
  'sf-mono': 'SF Mono',
  menlo: 'Menlo',
  monaco: 'Monaco',
  'fira-code': 'Fira Code',
  'cascadia-code': 'Cascadia Code',
  'source-code-pro': 'Source Code Pro',
  'ibm-plex-mono': 'IBM Plex Mono',
  hack: 'Hack',
  'roboto-mono': 'Roboto Mono',
  'ubuntu-mono': 'Ubuntu Mono'
}

/** The CSS font stack for a font. */
export function fontStack(family: FontFamily): string {
  const fallback = `${BUNDLED}, ui-monospace, Menlo, monospace`
  return family === 'jetbrains-mono' ? fallback : `'${FONT_NAMES[family]}', ${fallback}`
}

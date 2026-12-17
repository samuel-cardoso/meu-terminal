import type { Theme } from '../settings'

/**
 * Design tokens for both themes, taken from the visual prototype.
 *
 * Accessibility rules (checked by tokens.test.ts):
 * - no pure black (#000000) or pure white (#FFFFFF);
 * - every color is opaque: no transparency or blur anywhere in the window;
 * - text colors reach WCAG AA (4.5:1) on every surface they sit on.
 */
export interface ColorTokens {
  /** Main window background. */
  window: string
  /** Title bar background. */
  titleBar: string
  /** Side panels (project list, file tree). */
  sidebar: string
  /** Raised surfaces: cards, popovers. */
  surface: string
  /** Buttons at rest. */
  control: string
  /** Buttons on hover. */
  controlHover: string
  controlBorder: string
  /** Hairlines between areas. */
  divider: string
  windowBorder: string
  text: string
  textSecondary: string
  textMuted: string
  accent: string
  /** Text drawn on top of `accent`. */
  onAccent: string
  success: string
  warning: string
  danger: string
  focusRing: string
  /** Brand colors of the m_ logo. */
  logoTile: string
  logoMark: string
  logoCursor: string
}

export const colors: Record<Theme, ColorTokens> = {
  dark: {
    window: '#161A21',
    titleBar: '#1B2028',
    sidebar: '#191E26',
    surface: '#1E232C',
    control: '#202631',
    controlHover: '#29303D',
    controlBorder: '#323B4B',
    divider: '#272E3A',
    windowBorder: '#2C3442',
    text: '#ECEFF4',
    textSecondary: '#D3D9E3',
    textMuted: '#A3ABBB',
    accent: '#8FB8FF',
    onAccent: '#0B0E14',
    success: '#7BD88F',
    warning: '#FF9B5E',
    danger: '#FF7A90',
    focusRing: '#8FB8FF',
    logoTile: '#0B0F16',
    logoMark: '#ECEFF4',
    logoCursor: '#FFB15C'
  },
  light: {
    window: '#F7F3EA',
    titleBar: '#EEE8DC',
    sidebar: '#F1ECE2',
    surface: '#FBF8F2',
    control: '#FBF8F2',
    controlHover: '#E9E2D5',
    controlBorder: '#CFC5B3',
    divider: '#E0D8C8',
    windowBorder: '#CFC5B3',
    text: '#1A1A1F',
    textSecondary: '#2C2C34',
    textMuted: '#52525C',
    accent: '#1F5FCC',
    onAccent: '#FBF8F2',
    success: '#1B7A3F',
    warning: '#A4470B',
    danger: '#C2264A',
    focusRing: '#1F5FCC',
    logoTile: '#1B2028',
    logoMark: '#F7F3EA',
    logoCursor: '#FFB15C'
  }
}

export const typography = {
  /** JetBrains Mono everywhere: 0/O and 1/l/I stay distinct. */
  fontFamily: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, Menlo, monospace",
  /** Never thinner than medium. */
  fontWeight: { regular: 500, semibold: 600, bold: 700 },
  lineHeight: 1.6,
  letterSpacing: '0.02em',
  fontSize: { xs: 12, sm: 13, md: 14, base: 16, lg: 18, xl: 22 },
  /** Range of the A−/A+ control for the terminal, tree and editor. */
  terminalFontSize: { min: 13, default: 16, max: 22 }
} as const

/** 4px grid. */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const

export const radius = { sm: 6, md: 7, lg: 12 } as const

export const layout = { titleBarHeight: 40 } as const

export const motion = {
  /** Short and subtle. Disabled entirely under prefers-reduced-motion. */
  durationFast: '120ms',
  easing: 'cubic-bezier(0.2, 0, 0, 1)'
} as const

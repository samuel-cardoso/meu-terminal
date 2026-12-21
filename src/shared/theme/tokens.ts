import type { Theme } from '../settings'
import { fontStack } from './fonts'

/**
 * Design tokens for both themes. The window and the terminal use Claude's
 * own dark (#141413) and light (#FAF9F5).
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
  /** The selected row in a list, like the current project. */
  selected: string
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
  /** Brand colors of the tilde logo. */
  logoTile: string
  logoMark: string
  logoCursor: string
}

export const colors: Record<Theme, ColorTokens> = {
  dark: {
    // Claude's own dark (#141413) and light (#FAF9F5), with warm grays between.
    window: '#141413',
    titleBar: '#1A1A18',
    sidebar: '#171715',
    surface: '#1E1D1B',
    control: '#21201E',
    controlHover: '#2B2A27',
    selected: '#2A2926',
    controlBorder: '#3A3935',
    divider: '#292825',
    windowBorder: '#34332F',
    text: '#FAF9F5',
    textSecondary: '#E8E6DC',
    textMuted: '#B0AEA5',
    accent: '#8FB8FF',
    onAccent: '#141413',
    success: '#7BD88F',
    warning: '#FF9B5E',
    danger: '#FF7A90',
    focusRing: '#8FB8FF',
    logoTile: '#0E0E0D',
    logoMark: '#FAF9F5',
    logoCursor: '#FFB15C'
  },
  light: {
    window: '#FAF9F5',
    titleBar: '#F0EEE6',
    sidebar: '#F4F3EE',
    surface: '#FDFCFA',
    control: '#FDFCFA',
    controlHover: '#E8E6DC',
    selected: '#E3E1D7',
    controlBorder: '#CCC9BE',
    divider: '#E3E1D7',
    windowBorder: '#CCC9BE',
    text: '#141413',
    textSecondary: '#2D2C29',
    textMuted: '#5C5B56',
    accent: '#1F5FCC',
    onAccent: '#FAF9F5',
    success: '#1B7A3F',
    warning: '#A4470B',
    danger: '#C2264A',
    focusRing: '#1F5FCC',
    logoTile: '#1A1A18',
    logoMark: '#FAF9F5',
    logoCursor: '#FFB15C'
  }
}

/** The 16 ANSI colors plus the terminal's own background, text and cursor. */
export interface TerminalColorTokens {
  background: string
  foreground: string
  /** The text cursor. */
  cursor: string
  /** Character under a block cursor. */
  cursorAccent: string
  selectionBackground: string
  selectionForeground: string
  black: string
  red: string
  green: string
  yellow: string
  blue: string
  magenta: string
  cyan: string
  white: string
  brightBlack: string
  brightRed: string
  brightGreen: string
  brightYellow: string
  brightBlue: string
  brightMagenta: string
  brightCyan: string
  brightWhite: string
}

export const terminalColors: Record<Theme, TerminalColorTokens> = {
  dark: {
    background: colors.dark.window,
    foreground: colors.dark.text,
    cursor: colors.dark.logoCursor,
    cursorAccent: colors.dark.window,
    selectionBackground: colors.dark.accent,
    selectionForeground: colors.dark.onAccent,
    black: '#3A3935',
    red: '#FF7A90',
    green: '#7BD88F',
    yellow: '#F2C66D',
    blue: '#8FB8FF',
    magenta: '#D7A6FF',
    cyan: '#7ED6E6',
    white: '#E8E6DC',
    brightBlack: '#918F87',
    brightRed: '#FF9AAB',
    brightGreen: '#9BE6AB',
    brightYellow: '#FFD98A',
    brightBlue: '#B0CCFF',
    brightMagenta: '#E4C2FF',
    brightCyan: '#A3E6F0',
    brightWhite: '#FAF9F5'
  },
  light: {
    background: colors.light.window,
    foreground: colors.light.text,
    cursor: '#B4530A',
    cursorAccent: colors.light.window,
    selectionBackground: colors.light.accent,
    selectionForeground: colors.light.onAccent,
    black: '#141413',
    red: '#B3203F',
    green: '#1B7A3F',
    yellow: '#865700',
    blue: '#1F5FCC',
    magenta: '#8A3DAE',
    cyan: '#0E6B7A',
    white: '#5C5B56',
    brightBlack: '#64625D',
    brightRed: '#A51D3A',
    brightGreen: '#1A713A',
    brightYellow: '#7A5000',
    brightBlue: '#1C56B8',
    brightMagenta: '#7D379E',
    brightCyan: '#0C6170',
    brightWhite: '#2D2C29'
  }
}

/**
 * Syntax colors in the code editor, from the prototype. The light ones are a
 * touch darker so they stay readable on changed lines, too.
 */
// A type, not an interface, so Object.values knows every value is a string.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type SyntaxColorTokens = {
  keyword: string
  string: string
  number: string
  comment: string
  function: string
  type: string
  punctuation: string
  text: string
  tag: string
}

export const syntaxColors: Record<Theme, SyntaxColorTokens> = {
  dark: {
    keyword: '#C9A0FF',
    string: '#9FE0A8',
    number: '#FFB27A',
    comment: '#918F87',
    function: '#8FB8FF',
    type: '#F2D27B',
    punctuation: '#BAB8AF',
    text: '#E8E6DC',
    tag: '#FF8FA3'
  },
  light: {
    keyword: '#7A3FC8',
    string: '#166A36',
    number: '#9C4608',
    comment: '#5E5D58',
    function: '#1C55B8',
    type: '#785400',
    punctuation: '#46453F',
    text: '#141413',
    tag: '#AE1F41'
  }
}

/**
 * Colors a project can wear: the bar in the project list, its border when
 * selected, the terminal cursor and the chosen option of a toggle. Each has a
 * variant per theme that stands out (3:1 or more) against the window
 * background, and window-colored text on top of it reads at 4.5:1 or more.
 */
export const PROJECT_COLORS = [
  'blue',
  'cyan',
  'teal',
  'green',
  'lime',
  'yellow',
  'orange',
  'red',
  'pink',
  'purple'
] as const

export type ProjectColor = (typeof PROJECT_COLORS)[number]

export const projectColors: Record<ProjectColor, Record<Theme, string>> = {
  blue: { dark: '#6EA8FE', light: '#2C64C9' },
  cyan: { dark: '#5FD4E6', light: '#097185' },
  teal: { dark: '#4FD1B0', light: '#0B7660' },
  green: { dark: '#7BD88F', light: '#1A763D' },
  lime: { dark: '#C6E06B', light: '#58710D' },
  yellow: { dark: '#F2C25B', light: '#8B6000' },
  orange: { dark: '#FF9B5E', light: '#A94E11' },
  red: { dark: '#FF7A90', light: '#C2264A' },
  pink: { dark: '#F28FD0', light: '#B13888' },
  purple: { dark: '#B69CFF', light: '#6E4BD8' }
}

export const typography = {
  /** JetBrains Mono everywhere: 0/O and 1/l/I stay distinct. */
  fontFamily: fontStack('jetbrains-mono'),
  /** Never thinner than medium. */
  fontWeight: { regular: 500, semibold: 600, bold: 700 },
  lineHeight: 1.6,
  /**
   * Line height of the terminal and the editor for each Settings choice.
   * Kept low by default: pictures drawn with block characters, like Claude
   * Code's logo, stretch in tall rows. Roomy is the prototype's 1.6.
   */
  lineSpacing: { compact: 1.15, normal: 1.35, relaxed: 1.6 },
  /** A little room between letters in the terminal, as a share of the font size. */
  terminalLetterSpacingEm: 0.03,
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

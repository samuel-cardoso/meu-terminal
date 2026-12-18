import { FONT_FAMILIES, FONT_NAMES, type FontFamily } from '@shared/theme/fonts'

const SAMPLE = 'mmmmmmmmmmlli10OOwW@#'
const BASES = ['serif', 'sans-serif'] as const

/**
 * The fonts this computer has, found by measuring a sample in each: a
 * font that is missing falls back to the base font and measures the same.
 * JetBrains Mono comes with the app, so it is always there.
 */
export function installedFonts(
  context: Pick<CanvasRenderingContext2D, 'font' | 'measureText'> | null = probeContext()
): FontFamily[] {
  if (!context) return ['jetbrains-mono']
  const width = (font: string): number => {
    context.font = `72px ${font}`
    return context.measureText(SAMPLE).width
  }
  const base = BASES.map(width)
  return FONT_FAMILIES.filter(
    (family) =>
      family === 'jetbrains-mono' ||
      BASES.some((fallback, index) => width(`'${FONT_NAMES[family]}', ${fallback}`) !== base[index])
  )
}

function probeContext(): CanvasRenderingContext2D | null {
  try {
    return document.createElement('canvas').getContext('2d')
  } catch {
    return null
  }
}

/** WCAG 2.x contrast helpers for #RRGGBB colors. */

export function parseHex(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!match?.[1]) throw new Error(`Expected a #RRGGBB color, got "${hex}"`)
  const value = Number.parseInt(match[1], 16)
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((channel) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number
  ]
  return (light + 0.05) / (dark + 0.05)
}

/**
 * Paints `color` over `base` at the given strength (0–1) and returns the
 * opaque result, so tinted backgrounds need no transparency.
 */
export function mixHex(color: string, base: string, amount: number): string {
  const top = parseHex(color)
  const bottom = parseHex(base)
  const channels = top.map((value, index) =>
    Math.round(value * amount + (bottom[index] ?? 0) * (1 - amount))
  )
  return `#${channels
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`
}

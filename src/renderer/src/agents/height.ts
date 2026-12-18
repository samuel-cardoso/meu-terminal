export interface HeightLimits {
  min: number
  max: number
}

/** A panel height inside its limits, in whole pixels; the minimum wins when there's no room. */
export function clampHeight(height: number, { min, max }: HeightLimits): number {
  return Math.round(Math.min(Math.max(height, min), Math.max(min, max)))
}

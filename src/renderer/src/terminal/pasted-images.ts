import type { ClipboardImage } from '@shared/ipc'

/**
 * Claude Code shows a pasted picture as a tag like "[Image #1]", numbered
 * in the order the pictures were pasted.
 */
const IMAGE_TAG = /\[Image #(\d+)\]/g

/** Where a tag sits on a row: cells `start` up to (not including) `end`. */
export interface ImageTag {
  n: number
  start: number
  end: number
}

/**
 * The image tags on one row. `cells` holds each cell's characters, ' ' for
 * an empty cell, and nothing at the second half of a wide character.
 */
export function imageTags(cells: readonly (string | undefined)[]): ImageTag[] {
  let text = ''
  const xs: number[] = []
  cells.forEach((chars, x) => {
    if (chars === undefined) return
    const shown = chars === '' ? ' ' : chars
    text += shown
    xs.push(...Array.from({ length: shown.length }, () => x))
  })
  const tags: ImageTag[] = []
  for (const match of text.matchAll(IMAGE_TAG)) {
    const start = xs[match.index]
    const last = xs[match.index + match[0].length - 1]
    if (start === undefined || last === undefined) continue
    tags.push({ n: Number(match[1]), start, end: last + 1 })
  }
  return tags
}

/** How long a pasted picture waits for its tag to show. */
export const TAG_WAIT_MS = 10_000
/** The most pictures a terminal keeps for previews. */
export const IMAGES_MAX = 20

/**
 * The pictures pasted in one terminal, by the number Claude Code gave
 * each. A paste notes the tags already on screen; the first new tag that
 * shows up after it gets the picture.
 */
export class PastedImages {
  private readonly byNumber = new Map<number, ClipboardImage>()
  private waiting: { image: ClipboardImage; seen: ReadonlySet<number>; until: number } | null = null

  /** A picture was pasted while the tags in `seen` were on screen. */
  pasted(image: ClipboardImage, seen: ReadonlySet<number>, now: number): void {
    this.waiting = { image, seen, until: now + TAG_WAIT_MS }
  }

  /** Whether a pasted picture is still waiting for its tag. */
  isWaiting(now: number): boolean {
    if (this.waiting && now > this.waiting.until) this.waiting = null
    return this.waiting !== null
  }

  /**
   * The tags on screen now. When one is new since the paste, the waiting
   * picture takes its number (the highest, if several are new). True then.
   */
  saw(tags: Iterable<number>, now: number): boolean {
    if (!this.isWaiting(now) || !this.waiting) return false
    const { image, seen } = this.waiting
    let newest = -1
    for (const n of tags) if (!seen.has(n) && n > newest) newest = n
    if (newest < 0) return false
    this.waiting = null
    // A number used again (after /clear, say) gets the new picture.
    this.byNumber.delete(newest)
    this.byNumber.set(newest, image)
    for (const n of this.byNumber.keys()) {
      if (this.byNumber.size <= IMAGES_MAX) break
      this.byNumber.delete(n)
    }
    return true
  }

  get(n: number): ClipboardImage | undefined {
    return this.byNumber.get(n)
  }

  clear(): void {
    this.byNumber.clear()
    this.waiting = null
  }
}

/** The preview's largest size on screen, in CSS pixels. */
export const PREVIEW_SHOWN = { width: 360, height: 240 }
const EDGE = 8
const GAP = 16

/**
 * Where the preview goes for a pointer at (x, y) in a window of the given
 * size: above the pointer when it fits, else below, never past an edge.
 */
export function previewBox(
  image: Pick<ClipboardImage, 'width' | 'height'>,
  pointer: { x: number; y: number },
  window: { width: number; height: number }
): { left: number; top: number; width: number; height: number } {
  const scale = Math.min(1, PREVIEW_SHOWN.width / image.width, PREVIEW_SHOWN.height / image.height)
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  const left = Math.max(EDGE, Math.min(pointer.x - width / 2, window.width - width - EDGE))
  const above = pointer.y - height - GAP
  const top =
    above >= EDGE ? above : Math.max(EDGE, Math.min(pointer.y + GAP, window.height - height - EDGE))
  return { left: Math.round(left), top: Math.round(top), width, height }
}

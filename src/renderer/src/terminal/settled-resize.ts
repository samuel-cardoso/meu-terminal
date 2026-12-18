export interface Size {
  cols: number
  rows: number
}

/** How long the terminal's size must stay the same before the program hears of it. */
export const RESIZE_SETTLE_MS = 120

export interface SettledResize {
  /** The terminal changed size: tell the program once it stops changing. */
  changed: (size: Size) => void
  /** The program already knows this size (it was started with it). */
  known: (size: Size) => void
  /** Sends a waiting size now. */
  flush: () => void
  dispose: () => void
}

/**
 * Passes size changes on to the program in the terminal, but only the last
 * one of a burst, and never the size it already has. Programs such as Claude
 * Code redraw their screen on every change; while the layout is still moving
 * (switching from the split view, the files panel opening) each redraw lands
 * on a screen that has since changed width and leaves a stretched copy behind.
 */
export function settledResize(
  send: (size: Size) => void,
  delayMs = RESIZE_SETTLE_MS
): SettledResize {
  let last: Size | null = null
  let waiting: Size | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const flush = (): void => {
    clearTimeout(timer)
    timer = undefined
    const size = waiting
    waiting = null
    if (!size) return
    if (last?.cols === size.cols && last.rows === size.rows) return
    last = size
    send(size)
  }

  return {
    changed: (size) => {
      waiting = { cols: size.cols, rows: size.rows }
      clearTimeout(timer)
      timer = setTimeout(flush, delayMs)
    },
    known: (size) => {
      last = { cols: size.cols, rows: size.rows }
    },
    flush,
    dispose: () => {
      clearTimeout(timer)
      timer = undefined
      waiting = null
    }
  }
}

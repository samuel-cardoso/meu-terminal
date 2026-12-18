import type { IMarker, Terminal } from '@xterm/xterm'

/**
 * Claude Code's classic screen redraws itself when the terminal changes size:
 * it goes to the top of the screen, wipes it and prints the conversation
 * again, laid out for the new size. What had already scrolled off the top
 * stays in the scrollback, so the part both hold shows twice (the banner and
 * the prompt repeated, or the last answer twice). After such a redraw this
 * finds the rows above it that the redraw repeats and takes them out.
 */

/** The text of one row, cell by cell (what a cell shows, '' for nothing). */
export interface TextRows {
  /** The row the redraw started on: rows above it come from before. */
  redraw: number
  /** Rows in all, the redraw's included. */
  end: number
  cells: (y: number) => string[]
}

/** Never compare more than this many characters of the redraw. */
const REDRAW_CHARS_MAX = 60_000
/** How far above the redraw a repeat can start. */
const ROWS_BACK_MAX = 2000
/**
 * The repeat must be this long before anything is taken out, so a short line
 * that merely looks like the start of the redraw stays...
 */
const REPEAT_MIN = 24
/** ...unless it fills whole rows and is at least this long. */
const REPEAT_ROWS_MIN = 4

interface Spot {
  y: number
  x: number
}

/**
 * Lines and blocks (─ │ ▎ █ and the like) that Claude Code draws around and
 * in front of text, and repeats at the start of every row a line wraps onto,
 * so they differ between two layouts of the same text.
 */
const DRAWING = /[\u2500-\u259f]/

/** Whether a cell holds text, not just room or drawing. */
const isText = (chars: string): boolean =>
  Array.from(chars).some((char) => char.trim() !== '' && !DRAWING.test(char))

/**
 * The text of rows `from` to `to` without spaces or drawing, and where each
 * character of it sits.
 */
function squeeze(rows: TextRows, from: number, to: number, limit: number) {
  let text = ''
  const spots: Spot[] = []
  for (let y = from; y < to && text.length < limit; y++) {
    rows.cells(y).forEach((chars, x) => {
      for (const char of chars) {
        if (char.trim() === '' || DRAWING.test(char)) continue
        spots.push(...Array.from({ length: char.length }, () => ({ y, x })))
        text += char
      }
    })
  }
  return { text, spots }
}

/**
 * Where the text the redraw repeats starts above it: the row, and the cell
 * in it where the copy begins (0 when the whole row is a copy). Null when the
 * redraw doesn't start by repeating what is right above it.
 */
export function findCopy(rows: TextRows): Spot | null {
  if (rows.redraw <= 0) return null
  const redrawn = squeeze(rows, rows.redraw, rows.end, REDRAW_CHARS_MAX).text
  if (redrawn.length < REPEAT_MIN) return null
  const from = Math.max(0, rows.redraw - ROWS_BACK_MAX)
  const tail = squeeze(rows, from, rows.redraw, Infinity)
  // The earliest place the text above starts over as the redraw does is the
  // whole copy.
  const first = redrawn[0] ?? ''
  for (let at = Math.max(0, tail.text.length - redrawn.length); at < tail.text.length; at++) {
    if (tail.text[at] !== first || !redrawn.startsWith(tail.text.slice(at))) continue
    const spot = tail.spots[at]
    if (!spot) return null
    const alone = !rows.cells(spot.y).slice(0, spot.x).some(isText)
    // A short repeat only counts as whole rows, like the "~/proj" under the banner.
    const length = tail.text.length - at
    if (length < REPEAT_MIN && !(alone && length >= REPEAT_ROWS_MIN)) return null
    return { y: spot.y, x: alone ? 0 : spot.x }
  }
  return null
}

/** The parts of xterm's own buffer this needs, which its public API doesn't offer. */
interface CoreBuffer {
  ybase: number
  ydisp: number
  lines: {
    length: number
    get: (index: number) => CoreLine | undefined
    splice: (start: number, deleteCount: number) => void
  }
  getNullCell: () => unknown
}

interface CoreLine {
  length: number
  replaceCells: (start: number, end: number, fill: unknown) => void
}

function normalBuffer(term: Terminal): CoreBuffer | null {
  const core = (term as unknown as { _core?: { buffers?: { normal?: unknown } } })._core
  const buffer = core?.buffers?.normal as Partial<CoreBuffer> | undefined
  if (
    !buffer ||
    typeof buffer.ybase !== 'number' ||
    typeof buffer.ydisp !== 'number' ||
    typeof buffer.lines?.splice !== 'function' ||
    typeof buffer.lines.get !== 'function' ||
    typeof buffer.getNullCell !== 'function'
  ) {
    return null
  }
  return buffer as CoreBuffer
}

function textRows(term: Terminal, redraw: number): TextRows {
  const buffer = term.buffer.normal
  return {
    redraw,
    end: buffer.length,
    cells: (y) => {
      const line = buffer.getLine(y)
      if (!line) return []
      const cells: (string | undefined)[] = []
      for (let x = 0; x < line.length; x++) {
        const cell = line.getCell(x)
        if (!cell || cell.getWidth() === 0) continue
        cells[x] = cell.getChars()
      }
      return Array.from(cells, (chars) => chars ?? '')
    }
  }
}

/**
 * Takes out the rows above row `redraw` that the redraw repeats. Only rows
 * in the scrollback are touched. True when something was removed.
 */
export function removeCopy(term: Terminal, redraw: number): boolean {
  if (term.buffer.active.type !== 'normal') return false
  const buffer = normalBuffer(term)
  if (buffer?.ybase !== term.buffer.normal.baseY || redraw > buffer.ybase) return false
  const copy = findCopy(textRows(term, redraw))
  if (!copy) return false
  const first = copy.x > 0 ? copy.y + 1 : copy.y
  if (copy.x > 0) {
    const line = buffer.lines.get(copy.y)
    line?.replaceCells(copy.x, line.length, buffer.getNullCell())
  }
  const count = redraw - first
  if (count > 0) {
    const atBottom = buffer.ydisp === buffer.ybase
    buffer.lines.splice(first, count)
    buffer.ybase -= count
    buffer.ydisp = atBottom ? buffer.ybase : Math.min(buffer.ydisp, buffer.ybase)
  }
  // Let the scrollbar know the scrollback got shorter.
  const core = (term as unknown as { _core?: { _viewport?: { queueSync?: () => void } } })._core
  core?._viewport?.queueSync?.()
  if (typeof term.refresh === 'function') term.refresh(0, term.rows - 1)
  return true
}

/** Claude Code's full redraw starts by going to the top left and wiping a row. */
const FULL_REDRAW = '\x1b[H\x1b[2K'
/** How long the output has to stop before the redraw counts as done. */
const QUIET_MS = 150
/** Give up on a redraw that never comes. */
const WAIT_MS = 2000

export interface RedrawCopies {
  /** The program was just told of a new size. */
  resized: () => void
  /** Output from the program, before it is written to the terminal. */
  output: (data: string) => void
  dispose: () => void
}

/**
 * Watches for the redraw after a size change and, once it's done, removes
 * the copy it left above itself.
 */
export function watchRedrawCopies(term: Terminal): RedrawCopies {
  let armedUntil = 0
  let start: IMarker | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  const finish = (): void => {
    const marker = start
    start = null
    if (!marker) return
    if (!marker.isDisposed && marker.line >= 0) removeCopy(term, marker.line)
    marker.dispose()
  }
  const parsed = term.onWriteParsed(() => {
    if (!start) return
    clearTimeout(timer)
    timer = setTimeout(finish, QUIET_MS)
  })
  return {
    resized: () => {
      armedUntil = performance.now() + WAIT_MS
    },
    output: (data) => {
      if (start || performance.now() > armedUntil || !data.includes(FULL_REDRAW)) return
      armedUntil = 0
      // Mark the top of the screen as it is just before this output, once
      // everything written earlier has landed.
      term.write('', () => {
        if (term.buffer.active.type !== 'normal') return
        start?.dispose()
        start = term.registerMarker(-term.buffer.normal.cursorY)
      })
    },
    dispose: () => {
      clearTimeout(timer)
      parsed.dispose()
      start?.dispose()
    }
  }
}

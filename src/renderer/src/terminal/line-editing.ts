/**
 * Editing the command line like a text box: click to put the cursor there,
 * and delete or type over text selected with the mouse. The shell (or
 * Claude Code) only understands keys, so both turn into arrow keys and
 * backspaces sent from where its cursor is now.
 */

/** What these helpers need from xterm's buffer. */
export interface LineCells {
  /** Row `y` of the buffer (0 is the top of the scrollback). */
  row: (y: number) => RowCells | undefined
}

export interface RowCells {
  /** The row continues the one above it (the line was too long and wrapped). */
  isWrapped: boolean
  length: number
  /** 0 for the right half of a wide character, else 1 or 2. */
  width: (x: number) => number
  /** The text in the cell, '' when nothing was ever written there. */
  chars: (x: number) => string
}

export interface CellPosition {
  x: number
  y: number
}

export interface KeyModes {
  /** Arrows are sent as ESC O D instead of ESC [ D. */
  applicationCursorKeys: boolean
}

/** First and last rows of the line (wrapped rows included) that holds row `y`. */
export function lineRows(cells: LineCells, y: number): { top: number; bottom: number } {
  let top = y
  while (top > 0 && cells.row(top)?.isWrapped) top--
  let bottom = y
  while (cells.row(bottom + 1)?.isWrapped) bottom++
  return { top, bottom }
}

/** Characters from the start of the line at row `top` up to (not including) `to`. */
function charsBefore(cells: LineCells, top: number, to: CellPosition): number {
  let count = 0
  for (let y = top; y <= to.y; y++) {
    const row = cells.row(y)
    if (!row) break
    const end = y === to.y ? Math.min(to.x, row.length) : row.length
    for (let x = 0; x < end; x++) if (row.width(x) > 0) count++
  }
  return count
}

const before = (a: CellPosition, b: CellPosition): boolean =>
  a.y < b.y || (a.y === b.y && a.x < b.x)

/**
 * Where the command ends. Past the cursor, it runs until a cell nothing was
 * written to (zsh jumps over the gap before a right-side prompt) and doesn't
 * count blanks at its end. It never ends before the cursor.
 */
function textEnd(
  cells: LineCells,
  top: number,
  bottom: number,
  cursor: CellPosition
): CellPosition {
  let stop: CellPosition | null = null
  let lastText: CellPosition = { x: 0, y: top }
  for (let y = Math.max(top, cursor.y); y <= bottom && !stop; y++) {
    const row = cells.row(y)
    if (!row) break
    for (let x = y === cursor.y ? cursor.x : 0; x < row.length; x++) {
      const width = row.width(x)
      if (width === 0) continue
      const chars = row.chars(x)
      if (chars === '') {
        stop = { x, y }
        break
      }
      if (chars.trim() !== '') lastText = { x: x + width, y }
    }
  }
  return before(lastText, cursor) ? cursor : lastText
}

function arrows(count: number, modes: KeyModes): string {
  const prefix = modes.applicationCursorKeys ? '\x1bO' : '\x1b['
  if (count === 0) return ''
  return (count > 0 ? `${prefix}C` : `${prefix}D`).repeat(Math.abs(count))
}

/**
 * Keys that move the cursor to the clicked cell, or null when the click is
 * not on the line the cursor is on (the shell can't go there with arrows).
 * A click past the end of the text stops at the end.
 */
export function keysToMove(
  cells: LineCells,
  cursor: CellPosition,
  target: CellPosition,
  modes: KeyModes
): string | null {
  const { top, bottom } = lineRows(cells, cursor.y)
  if (target.y < top || target.y > bottom) return null
  const end = textEnd(cells, top, bottom, cursor)
  const to = before(end, target) ? end : target
  // Past the end and the cursor is already there: nothing to do.
  const from = before(end, cursor) ? end : cursor
  return arrows(charsBefore(cells, top, to) - charsBefore(cells, top, from), modes)
}

/**
 * Keys that delete the selected text, or null when the selection isn't all
 * on the cursor's line. The cursor goes to the end of the selection and
 * backspaces over it, which every line editor understands.
 */
export function keysToDelete(
  cells: LineCells,
  cursor: CellPosition,
  selection: { start: CellPosition; end: CellPosition },
  modes: KeyModes
): string | null {
  const { top, bottom } = lineRows(cells, cursor.y)
  const { start } = selection
  let { end } = selection
  if (start.y < top || end.y > bottom || !before(start, end)) return null
  const textStop = textEnd(cells, top, bottom, cursor)
  if (before(textStop, end)) end = textStop
  if (!before(start, end)) return null
  const count = charsBefore(cells, top, end) - charsBefore(cells, top, start)
  if (count <= 0) return null
  const move = keysToMove(cells, cursor, end, modes) ?? ''
  return move + '\x7f'.repeat(count)
}

const graphemes = new Intl.Segmenter()

/** A key that types text: one character, no ⌘ or ⌃. */
export function isTypingKey(event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey'>): boolean {
  return !event.metaKey && !event.ctrlKey && [...graphemes.segment(event.key)].length === 1
}

/**
 * Mac text-editing keys a shell doesn't know, turned into the keys it does:
 * ⌘← / ⌘→ start and end of line, ⌥← / ⌥→ a word, ⌘⌫ and ⌥⌫ delete back to
 * the start of the line or the word, and ⇧⌘← / ⇧⌘→ select to either end.
 */
export function macEditingKeys(
  event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'altKey' | 'ctrlKey' | 'shiftKey'>
): string | null {
  if (event.ctrlKey) return null
  const { key, metaKey, altKey, shiftKey } = event
  if (metaKey && !altKey) {
    if (key === 'ArrowLeft') return shiftKey ? '\x1b[1;2H' : '\x01'
    if (key === 'ArrowRight') return shiftKey ? '\x1b[1;2F' : '\x05'
    if (key === 'Backspace' && !shiftKey) return '\x15'
  }
  if (altKey && !metaKey && !shiftKey) {
    if (key === 'ArrowLeft') return '\x1bb'
    if (key === 'ArrowRight') return '\x1bf'
    if (key === 'Backspace') return '\x17'
  }
  return null
}

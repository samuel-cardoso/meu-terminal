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

/**
 * Claude Code's input box: the rows between the two lines of ─ it draws above
 * and below what you type. Claude Code wraps long text itself, so those rows
 * aren't marked as wrapped, and its cursor goes from row to row with ↑ and ↓.
 */
export interface PromptBox {
  /** First and last rows of text in the box. */
  top: number
  bottom: number
  /** How wide the lines of ─ are, which is how wide the box is. */
  width: number
}

/** Where the text starts on every row of the box, after "❯ " or its indent. */
const PROMPT_INDENT = 2
/** Never look further than this for the lines of ─. */
const PROMPT_ROWS_MAX = 400

function ruleWidth(row: RowCells): number {
  let width = 0
  for (let x = 0; x < row.length; x++) {
    const chars = row.chars(x)
    if (chars === '' || chars === ' ') continue
    if (chars !== '─') return 0
    width++
  }
  return width >= 8 ? width : 0
}

/** Where the text on a row ends, never before the indent. */
function rowEnd(row: RowCells): number {
  let end = PROMPT_INDENT
  for (let x = 0; x < row.length; x++) {
    const width = row.width(x)
    if (width > 0 && row.chars(x).trim() !== '') end = Math.max(end, x + width)
  }
  return end
}

/** The box around row `y`, or null when row `y` isn't inside one. */
export function promptBox(cells: LineCells, y: number): PromptBox | null {
  let top = -1
  let width = 0
  for (let at = y; at >= 0 && y - at < PROMPT_ROWS_MAX; at--) {
    const row = cells.row(at)
    if (!row) return null
    width = ruleWidth(row)
    if (width > 0) {
      top = at + 1
      break
    }
  }
  if (top < 0 || top > y) return null
  let bottom = -1
  for (let at = y; y - at > -PROMPT_ROWS_MAX; at++) {
    const row = cells.row(at)
    if (!row) return null
    if (ruleWidth(row) > 0) {
      bottom = at - 1
      break
    }
  }
  if (bottom < y) return null
  // The first row starts with Claude Code's prompt, "❯ " (or "! " for a
  // shell command), which tells the box apart from lines a program drew.
  const first = cells.row(top)
  if (!first || !['❯', '>', '!'].includes(first.chars(0)) || first.chars(1).trim() !== '') {
    return null
  }
  return { top, bottom, width }
}

/** The word at the end of a row, or at the start when `fromStart`. */
function edgeWord(row: RowCells, fromStart: boolean): number {
  const end = rowEnd(row)
  let count = 0
  if (fromStart) {
    for (let x = PROMPT_INDENT; x < end; x++) {
      if (row.width(x) === 0) continue
      if (row.chars(x).trim() === '') break
      count++
    }
  } else {
    for (let x = end - 1; x >= PROMPT_INDENT; x--) {
      if (row.width(x) === 0) continue
      if (row.chars(x).trim() === '') break
      count++
    }
  }
  return count
}

/**
 * Characters between row `y` and the next one: the space or line break the
 * row ended at, or none when a word too long for the box was cut in two.
 */
function rowBreak(cells: LineCells, box: PromptBox, y: number): number {
  const row = cells.row(y)
  const next = cells.row(y + 1)
  if (!row || !next) return 1
  const room = box.width - 2 * PROMPT_INDENT
  // A word is only cut when it can't fit on a row of its own, so a row that
  // isn't full, or ends where two short words meet, ended at a space.
  if (rowEnd(row) - PROMPT_INDENT < room) return 1
  const last = edgeWord(row, false)
  const first = edgeWord(next, true)
  if (last === 0 || first === 0) return 1
  return last + first > room ? 0 : 1
}

/**
 * Claude Code shows a pasted image or a long paste as one tag, like
 * "[Image #1]" or "[Pasted text #1 +29 lines]", and the arrows and ⌫ skip
 * over the whole tag at once.
 */
const PROMPT_TAG = /\[(?:Image #\d+|Pasted text #\d+(?: \+\d+ lines?)?)\]/g

/** The cells each character of a row's text takes, a tag counting as one. */
function rowChars(row: RowCells): { x: number; end: number }[] {
  const end = rowEnd(row)
  const cells: { x: number; end: number; chars: string }[] = []
  for (let x = PROMPT_INDENT; x < end; x++) {
    const width = row.width(x)
    if (width === 0) continue
    cells.push({ x, end: x + width, chars: row.chars(x) || ' ' })
  }
  const text = cells.map((cell) => cell.chars).join('')
  // Each cell holds one character of `text` here, as tags are plain ASCII.
  const tags = new Map<number, number>()
  for (const tag of text.matchAll(PROMPT_TAG)) tags.set(tag.index, tag[0].length)
  const chars: { x: number; end: number }[] = []
  let skip = 0
  cells.forEach((cell, index) => {
    if (skip > 0) {
      skip--
      return
    }
    const length = tags.get(index) ?? 1
    skip = length - 1
    chars.push({ x: cell.x, end: cells[index + skip]?.end ?? cell.end })
  })
  return chars
}

/** A position in the box, moved onto its rows and off the middle of a tag. */
function clampToBox(cells: LineCells, box: PromptBox, at: CellPosition): CellPosition {
  const y = Math.min(Math.max(at.y, box.top), box.bottom)
  const row = cells.row(y)
  if (!row) return { x: PROMPT_INDENT, y }
  const x = Math.min(Math.max(at.x, PROMPT_INDENT), rowEnd(row))
  for (const char of rowChars(row)) {
    if (x > char.x && x < char.end) {
      return { x: x - char.x <= char.end - x ? char.x : char.end, y }
    }
  }
  return { x, y }
}

/** Characters from `from` up to `to`, both in the box, `from` coming first. */
function charsInBox(
  cells: LineCells,
  box: PromptBox,
  from: CellPosition,
  to: CellPosition
): number {
  let count = 0
  for (let y = from.y; y <= to.y; y++) {
    const row = cells.row(y)
    if (!row) break
    const start = y === from.y ? from.x : PROMPT_INDENT
    const end = y === to.y ? to.x : Infinity
    for (const char of rowChars(row)) if (char.x >= start && char.x < end) count++
    if (y < to.y) count += rowBreak(cells, box, y)
  }
  return count
}

/** ↑ or ↓ pressed `rows` times (negative goes up). */
export function rowKeys(rows: number, modes: KeyModes): string {
  const prefix = modes.applicationCursorKeys ? '\x1bO' : '\x1b['
  if (rows === 0) return ''
  return (rows > 0 ? `${prefix}B` : `${prefix}A`).repeat(Math.abs(rows))
}

/**
 * Keys that move the cursor along its own row of the box to column `x`,
 * stopping at the indent and at the end of the row's text.
 */
export function keysAlongRow(
  cells: LineCells,
  box: PromptBox,
  cursor: CellPosition,
  x: number,
  modes: KeyModes
): string {
  const from = clampToBox(cells, box, cursor)
  const to = clampToBox(cells, box, { x, y: cursor.y })
  const count = before(to, from)
    ? -charsInBox(cells, box, to, from)
    : charsInBox(cells, box, from, to)
  return arrows(count, modes)
}

/**
 * Where the cursor has to go, and how many backspaces then delete the
 * selected text, for a selection inside the box. Null when the selection
 * leaves the box or holds no text.
 */
export function promptDeletion(
  cells: LineCells,
  box: PromptBox,
  selection: { start: CellPosition; end: CellPosition }
): { end: CellPosition; count: number } | null {
  const { start, end } = selection
  if (start.y < box.top || end.y > box.bottom || !before(start, end)) return null
  const from = clampToBox(cells, box, start)
  const to = clampToBox(cells, box, end)
  if (!before(from, to)) return null
  const count = charsInBox(cells, box, from, to)
  return count > 0 ? { end: to, count } : null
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

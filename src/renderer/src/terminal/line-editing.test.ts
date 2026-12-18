import { describe, expect, it } from 'vitest'
import {
  isTypingKey,
  keysAlongRow,
  keysToDelete,
  keysToMove,
  lineRows,
  macEditingKeys,
  promptBox,
  promptDeletion,
  rowKeys,
  type LineCells
} from './line-editing'

/**
 * A screen from rows of text, `cols` wide. A row starting with '↩' continues
 * the one above. '界' takes two cells and '·' is a cell nothing was written to.
 */
function screen(cols: number, rows: string[]): LineCells {
  const parsed = rows.map((text) => {
    const isWrapped = text.startsWith('↩')
    const cells: { chars: string; width: number }[] = []
    for (const char of isWrapped ? text.slice(1) : text) {
      if (char === '界') cells.push({ chars: char, width: 2 }, { chars: '', width: 0 })
      else cells.push({ chars: char === '·' ? '' : char, width: 1 })
    }
    while (cells.length < cols) cells.push({ chars: '', width: 1 })
    return { isWrapped, cells }
  })
  return {
    row: (y) => {
      const row = parsed[y]
      if (!row) return undefined
      return {
        isWrapped: row.isWrapped,
        length: cols,
        width: (x) => row.cells[x]?.width ?? 1,
        chars: (x) => row.cells[x]?.chars ?? ''
      }
    }
  }
}

const normal = { applicationCursorKeys: false }
const LEFT = '\x1b[D'
const RIGHT = '\x1b[C'

describe('lineRows', () => {
  it('finds every row of a wrapped line', () => {
    const cells = screen(10, ['old output', '$ echo one', '↩ two thre', '↩e', 'other'])
    expect(lineRows(cells, 2)).toEqual({ top: 1, bottom: 3 })
    expect(lineRows(cells, 0)).toEqual({ top: 0, bottom: 0 })
  })
})

describe('keysToMove', () => {
  const cells = screen(12, ['$ echo hello', '↩ world', 'next'])
  // The cursor sits after "world", at the end of the line.
  const cursor = { x: 6, y: 1 }

  it('moves left to a clicked letter, across wrapped rows', () => {
    // "hello world" with the space wrapped: 11 characters from the "h".
    expect(keysToMove(cells, cursor, { x: 7, y: 0 }, normal)).toBe(LEFT.repeat(11))
  })

  it('moves right, and stops at the end of the text', () => {
    expect(keysToMove(cells, { x: 2, y: 0 }, { x: 4, y: 0 }, normal)).toBe(RIGHT.repeat(2))
    expect(keysToMove(cells, { x: 2, y: 0 }, { x: 11, y: 1 }, normal)).toBe(RIGHT.repeat(16))
  })

  it('does nothing for a click on another line', () => {
    expect(keysToMove(cells, cursor, { x: 1, y: 2 }, normal)).toBeNull()
  })

  it('counts a wide character once and uses the application arrow keys', () => {
    const wide = screen(10, ['$ 界界ab'])
    expect(keysToMove(wide, { x: 8, y: 0 }, { x: 4, y: 0 }, { applicationCursorKeys: true })).toBe(
      '\x1bOD'.repeat(3)
    )
  })
})

describe('keysToDelete', () => {
  const cells = screen(20, ['$ echo hello world'])

  it('goes to the end of the selection and backspaces over it', () => {
    const cursor = { x: 18, y: 0 }
    const selection = { start: { x: 7, y: 0 }, end: { x: 12, y: 0 } }
    expect(keysToDelete(cells, cursor, selection, normal)).toBe(LEFT.repeat(6) + '\x7f'.repeat(5))
  })

  it('ignores empty cells past the end of the text', () => {
    const selection = { start: { x: 13, y: 0 }, end: { x: 20, y: 0 } }
    expect(keysToDelete(cells, { x: 18, y: 0 }, selection, normal)).toBe('\x7f'.repeat(5))
  })

  it('stops before the gap of a right-side prompt', () => {
    const prompt = screen(20, ['$ echo hi····[rp]'])
    const selection = { start: { x: 8, y: 0 }, end: { x: 18, y: 0 } }
    expect(keysToDelete(prompt, { x: 4, y: 0 }, selection, normal)).toBe(
      RIGHT.repeat(5) + '\x7f'.repeat(1)
    )
    expect(keysToMove(prompt, { x: 4, y: 0 }, { x: 15, y: 0 }, normal)).toBe(RIGHT.repeat(5))
  })

  it('leaves out blanks a program painted after the text', () => {
    const painted = screen(20, ['> ask claude        '])
    const selection = { start: { x: 6, y: 0 }, end: { x: 20, y: 0 } }
    expect(keysToDelete(painted, { x: 12, y: 0 }, selection, normal)).toBe('\x7f'.repeat(6))
  })

  it('leaves a selection off the cursor line alone', () => {
    const two = screen(10, ['earlier', '$ now'])
    const selection = { start: { x: 0, y: 0 }, end: { x: 3, y: 0 } }
    expect(keysToDelete(two, { x: 5, y: 1 }, selection, normal)).toBeNull()
  })
})

describe('keys', () => {
  it('knows a typing key', () => {
    expect(isTypingKey({ key: 'a', metaKey: false, ctrlKey: false })).toBe(true)
    expect(isTypingKey({ key: 'ç', metaKey: false, ctrlKey: false })).toBe(true)
    expect(isTypingKey({ key: 'Enter', metaKey: false, ctrlKey: false })).toBe(false)
    expect(isTypingKey({ key: 'c', metaKey: true, ctrlKey: false })).toBe(false)
  })

  it('turns Mac editing keys into ones the shell knows', () => {
    const key = (k: string, mods: Partial<Record<'metaKey' | 'altKey' | 'shiftKey', boolean>>) =>
      macEditingKeys({
        key: k,
        metaKey: false,
        altKey: false,
        ctrlKey: false,
        shiftKey: false,
        ...mods
      })
    expect(key('ArrowLeft', { metaKey: true })).toBe('\x01')
    expect(key('ArrowRight', { metaKey: true })).toBe('\x05')
    expect(key('ArrowLeft', { metaKey: true, shiftKey: true })).toBe('\x1b[1;2H')
    expect(key('ArrowLeft', { altKey: true })).toBe('\x1bb')
    expect(key('ArrowRight', { altKey: true })).toBe('\x1bf')
    expect(key('Backspace', { metaKey: true })).toBe('\x15')
    expect(key('Backspace', { altKey: true })).toBe('\x17')
    expect(key('ArrowLeft', {})).toBeNull()
    expect(key('k', { metaKey: true })).toBeNull()
  })
})

describe("Claude Code's input box", () => {
  const rule = '─'.repeat(30)
  // A 30-wide box. Claude Code leaves 2 cells free on the right, so a full
  // row holds 26 characters after the indent of 2.
  const box = screen(30, [
    'output',
    rule,
    '❯ the quick brown fox jumps',
    '  over the lazy dog and',
    '  [Image #1] runs home',
    rule,
    '  ⏵⏵ auto mode on'
  ])
  const UP = '\x1b[A'
  const DOWN = '\x1b[B'

  it('finds the rows between the two lines', () => {
    expect(promptBox(box, 3)).toEqual({ top: 2, bottom: 4, width: 30 })
    expect(promptBox(box, 0)).toBeNull()
    expect(promptBox(box, 6)).toBeNull()
  })

  it('needs the prompt on the first row', () => {
    const drawn = screen(20, [rule, 'just some text', rule])
    expect(promptBox(drawn, 1)).toBeNull()
  })

  it('goes between rows with the up and down keys', () => {
    expect(rowKeys(-2, normal)).toBe(UP.repeat(2))
    expect(rowKeys(1, normal)).toBe(DOWN)
    expect(rowKeys(-1, { applicationCursorKeys: true })).toBe('\x1bOA')
  })

  it('moves along a row, stopping at the indent and the end of the text', () => {
    const found = promptBox(box, 3)
    if (!found) throw new Error('no box')
    // From after "lazy" (x 15) to the "o" of "over".
    expect(keysAlongRow(box, found, { x: 15, y: 3 }, 2, normal)).toBe(LEFT.repeat(13))
    expect(keysAlongRow(box, found, { x: 15, y: 3 }, 0, normal)).toBe(LEFT.repeat(13))
    expect(keysAlongRow(box, found, { x: 15, y: 3 }, 29, normal)).toBe(RIGHT.repeat(8))
  })

  it('counts a pasted image as one character', () => {
    const found = promptBox(box, 4)
    if (!found) throw new Error('no box')
    // From the end of "runs home" back to the start of the row.
    expect(keysAlongRow(box, found, { x: 22, y: 4 }, 2, normal)).toBe(LEFT.repeat(11))
    // A click in the middle of the tag goes to its nearer side.
    expect(keysAlongRow(box, found, { x: 22, y: 4 }, 5, normal)).toBe(LEFT.repeat(11))
    expect(keysAlongRow(box, found, { x: 22, y: 4 }, 10, normal)).toBe(LEFT.repeat(10))
  })

  it('deletes a selection across rows, counting the space each row ended at', () => {
    const found = promptBox(box, 4)
    if (!found) throw new Error('no box')
    // "fox jumps" + space + "over".
    const deletion = promptDeletion(box, found, {
      start: { x: 18, y: 2 },
      end: { x: 6, y: 3 }
    })
    expect(deletion).toEqual({ end: { x: 6, y: 3 }, count: 14 })
  })

  it('knows a long word cut in two has no space between the rows', () => {
    const word = screen(30, [
      rule,
      '❯ see https://example.com/aa',
      '  aaaaaaaaaaaaaaaaaaaaaaaaa end',
      rule
    ])
    const found = promptBox(word, 2)
    if (!found) throw new Error('no box')
    const deletion = promptDeletion(word, found, { start: { x: 26, y: 1 }, end: { x: 4, y: 2 } })
    expect(deletion?.count).toBe(4)
  })

  it('knows a full row of short words still ended at a space', () => {
    const full = screen(30, [rule, '❯ aaaaaaa aaaaaaa aaaaaaa bb', '  next words', rule])
    const found = promptBox(full, 2)
    if (!found) throw new Error('no box')
    const deletion = promptDeletion(full, found, { start: { x: 26, y: 1 }, end: { x: 6, y: 2 } })
    expect(deletion?.count).toBe(7)
  })

  it('leaves a selection outside the box alone', () => {
    const found = promptBox(box, 3)
    if (!found) throw new Error('no box')
    expect(promptDeletion(box, found, { start: { x: 0, y: 0 }, end: { x: 4, y: 3 } })).toBeNull()
  })
})

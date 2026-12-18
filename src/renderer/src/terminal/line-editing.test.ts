import { describe, expect, it } from 'vitest'
import {
  isTypingKey,
  keysToDelete,
  keysToMove,
  lineRows,
  macEditingKeys,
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

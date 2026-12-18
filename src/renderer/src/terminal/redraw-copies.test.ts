import { describe, expect, it } from 'vitest'
import { findCopy, type TextRows } from './redraw-copies'

/** Rows of text; the redraw starts at row `redraw`. */
function rows(lines: string[], redraw: number): TextRows {
  return { redraw, end: lines.length, cells: (y) => Array.from(lines[y] ?? '') }
}

const banner = [
  ' ▐▛███▛█   Claude Code v2.1',
  '▝▜██████▀  Opus · API Usage',
  ' ▝▝   ▝▝   ~/meu-app',
  ''
]

describe('findCopy', () => {
  it('finds the banner the redraw printed again', () => {
    const lines = ['$ claude', ...banner, ...banner, '❯ a short prompt']
    expect(findCopy(rows(lines, 5))).toEqual({ y: 1, x: 0 })
  })

  it('matches text wrapped another way, with its bar in front of each row', () => {
    const lines = [
      '● Done',
      '▎ the aurora service keeps a small queue of j',
      'obs and each one waits',
      '▎ the aurora service keeps a',
      '▎ small queue of jobs and each',
      '▎ one waits',
      '❯ '
    ]
    expect(findCopy(rows(lines, 3))).toEqual({ y: 1, x: 0 })
  })

  it('cuts a row where the copy starts in the middle of it', () => {
    const lines = [
      '- Paragraph 3: the aurora service keeps jobs and ea',
      'ch one waits for its turn before the worker',
      '  each one waits for its turn before the worker picks',
      '  it up.'
    ]
    // The copy starts at the "ea" of "each", 49 cells into the first row.
    expect(findCopy(rows(lines, 2))).toEqual({ y: 0, x: 49 })
  })

  it('takes a short repeat only when it fills whole rows', () => {
    expect(
      findCopy(
        rows(
          [
            ' ▝▝   ▝▝   ~/meu-app',
            ' ▝▝   ▝▝   ~/meu-app',
            '▎ Auto mode is now on, and more text follows'
          ],
          1
        )
      )
    ).toEqual({ y: 0, x: 0 })
    expect(
      findCopy(rows(['the end: ~/meu-app', '~/meu-app and the rest of the screen goes on'], 1))
    ).toBeNull()
  })

  it('leaves text the redraw does not repeat', () => {
    const lines = ['$ npm test', 'all 12 tests passed', ...banner, '❯ ']
    expect(findCopy(rows(lines, 2))).toBeNull()
  })

  it('needs rows above the redraw', () => {
    expect(findCopy(rows([...banner, '❯ '], 0))).toBeNull()
  })
})

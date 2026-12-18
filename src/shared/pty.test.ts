import { describe, expect, it } from 'vitest'
import { isPtyId, isPtyWrite, parsePtyCreateOptions, parsePtySize } from './pty'

describe('parsePtySize', () => {
  it('accepts whole numbers in range', () => {
    expect(parsePtySize({ cols: 80, rows: 24 })).toEqual({ cols: 80, rows: 24 })
  })

  it('rejects zero, fractions, huge values and junk', () => {
    expect(parsePtySize({ cols: 0, rows: 24 })).toBeNull()
    expect(parsePtySize({ cols: 80.5, rows: 24 })).toBeNull()
    expect(parsePtySize({ cols: 80, rows: 9999 })).toBeNull()
    expect(parsePtySize('80x24')).toBeNull()
  })
})

describe('parsePtyCreateOptions', () => {
  it('passes an optional folder through', () => {
    expect(parsePtyCreateOptions({ cols: 80, rows: 24, cwd: '/tmp' })).toEqual({
      cols: 80,
      rows: 24,
      cwd: '/tmp'
    })
  })

  it('rejects a bad folder', () => {
    expect(parsePtyCreateOptions({ cols: 80, rows: 24, cwd: '' })).toBeNull()
    expect(parsePtyCreateOptions({ cols: 80, rows: 24, cwd: 42 })).toBeNull()
    expect(parsePtyCreateOptions({ cols: 80, rows: 24, cwd: 'a\0b' })).toBeNull()
  })
})

describe('isPtyId and isPtyWrite', () => {
  it('validate ids and payloads', () => {
    expect(isPtyId('3f2a-11')).toBe(true)
    expect(isPtyId('../../etc')).toBe(false)
    expect(isPtyWrite('ls\r')).toBe(true)
    expect(isPtyWrite(42)).toBe(false)
  })
})

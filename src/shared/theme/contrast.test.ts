import { describe, expect, it } from 'vitest'
import { contrastRatio, mixHex, parseHex } from './contrast'

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2)
  })

  it('does not depend on argument order', () => {
    expect(contrastRatio('#1F5FCC', '#F7F3EA')).toBe(contrastRatio('#F7F3EA', '#1F5FCC'))
  })
})

describe('parseHex', () => {
  it('rejects anything that is not #RRGGBB', () => {
    expect(() => parseHex('#FFF')).toThrow()
    expect(() => parseHex('rgba(0,0,0,0.5)')).toThrow()
  })
})

describe('mixHex', () => {
  it('blends two colors into an opaque one', () => {
    expect(mixHex('#FFFFFF', '#000000', 0.5)).toBe('#808080')
    expect(mixHex('#7BD88F', '#161A21', 0)).toBe('#161A21')
    expect(mixHex('#7BD88F', '#161A21', 1)).toBe('#7BD88F')
  })
})

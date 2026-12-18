import { describe, expect, it } from 'vitest'
import { clampHeight } from './height'

describe('clampHeight', () => {
  it('keeps a height between the limits', () => {
    expect(clampHeight(50, { min: 96, max: 400 })).toBe(96)
    expect(clampHeight(250.4, { min: 96, max: 400 })).toBe(250)
    expect(clampHeight(900, { min: 96, max: 400 })).toBe(400)
  })

  it('gives the minimum when there is no room at all', () => {
    expect(clampHeight(300, { min: 96, max: 20 })).toBe(96)
  })
})

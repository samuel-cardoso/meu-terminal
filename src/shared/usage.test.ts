import { describe, expect, it } from 'vitest'
import { readWindow, usageLevel, windowAt } from './usage'

describe('usageLevel', () => {
  it('is green below 70 %, orange from 70 % and red from 90 %', () => {
    expect(usageLevel(0)).toBe('ok')
    expect(usageLevel(69.9)).toBe('ok')
    expect(usageLevel(70)).toBe('warn')
    expect(usageLevel(89)).toBe('warn')
    expect(usageLevel(90)).toBe('high')
    expect(usageLevel(104)).toBe('high')
  })
})

describe('readWindow', () => {
  it('turns epoch seconds into milliseconds', () => {
    expect(readWindow(23.5, 1_800_000_000)).toEqual({
      usedPercent: 23.5,
      resetsAt: 1_800_000_000_000
    })
  })

  it('keeps the share when the reset time is missing or odd', () => {
    expect(readWindow(10, undefined)).toEqual({ usedPercent: 10, resetsAt: null })
    expect(readWindow(10, -5)).toEqual({ usedPercent: 10, resetsAt: null })
  })

  it('refuses a share that is not a number', () => {
    expect(readWindow('12', 1)).toBeNull()
    expect(readWindow(Number.NaN, 1)).toBeNull()
    expect(readWindow(-1, 1)).toBeNull()
  })
})

describe('windowAt', () => {
  const window = { usedPercent: 80, resetsAt: 10_000 }

  it('keeps a window that has not reset yet', () => {
    expect(windowAt(window, 9_999)).toBe(window)
  })

  it('counts nothing used once the reset time has passed', () => {
    expect(windowAt(window, 10_000)).toEqual({ usedPercent: 0, resetsAt: null })
  })

  it('passes null through', () => {
    expect(windowAt(null, 0)).toBeNull()
  })
})

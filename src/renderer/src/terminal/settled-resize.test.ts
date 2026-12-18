import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { settledResize } from './settled-resize'

describe('settledResize', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('sends only the last size of a burst, once it settles', () => {
    const send = vi.fn()
    const resize = settledResize(send, 100)
    resize.changed({ cols: 60, rows: 30 })
    resize.changed({ cols: 90, rows: 30 })
    vi.advanceTimersByTime(60)
    resize.changed({ cols: 120, rows: 40 })
    vi.advanceTimersByTime(99)
    expect(send).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(send).toHaveBeenCalledExactlyOnceWith({ cols: 120, rows: 40 })
  })

  it('skips a size the program already has', () => {
    const send = vi.fn()
    const resize = settledResize(send, 100)
    resize.known({ cols: 80, rows: 24 })
    resize.changed({ cols: 100, rows: 24 })
    resize.changed({ cols: 80, rows: 24 })
    vi.advanceTimersByTime(100)
    expect(send).not.toHaveBeenCalled()
  })

  it('sends a waiting size at once on flush, and nothing after dispose', () => {
    const send = vi.fn()
    const resize = settledResize(send, 100)
    resize.changed({ cols: 100, rows: 24 })
    resize.flush()
    expect(send).toHaveBeenCalledExactlyOnceWith({ cols: 100, rows: 24 })
    resize.changed({ cols: 110, rows: 24 })
    resize.dispose()
    vi.advanceTimersByTime(500)
    expect(send).toHaveBeenCalledTimes(1)
  })
})

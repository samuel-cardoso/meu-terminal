import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SplitResizeHandle } from './SplitResizeHandle'

function setup(ratio = 0.5) {
  const onResize = vi.fn()
  const onCommit = vi.fn()
  const onReset = vi.fn()
  render(
    <SplitResizeHandle
      label="Server and terminal heights"
      ratio={ratio}
      min={0.15}
      max={0.85}
      total={() => 800}
      onResize={onResize}
      onCommit={onCommit}
      onReset={onReset}
    />
  )
  const handle = screen.getByRole('separator', { name: 'Server and terminal heights' })
  handle.setPointerCapture = vi.fn()
  handle.hasPointerCapture = vi.fn(() => true)
  handle.releasePointerCapture = vi.fn()
  return { handle, onResize, onCommit, onReset, user: userEvent.setup() }
}

describe('SplitResizeHandle', () => {
  it('says how much of the height the top pane has, in percent', () => {
    const { handle } = setup(0.4)
    expect(handle).toHaveAttribute('aria-orientation', 'horizontal')
    expect(handle).toHaveAttribute('aria-valuenow', '40')
    expect(handle).toHaveAttribute('aria-valuemin', '15')
    expect(handle).toHaveAttribute('aria-valuemax', '85')
  })

  it('gives the top pane more height when dragged down, within its limits', () => {
    const { handle, onResize, onCommit } = setup()
    fireEvent.pointerDown(handle, { button: 0, clientY: 400, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 480, pointerId: 1 })
    expect(onResize).toHaveBeenLastCalledWith(0.6)
    fireEvent.pointerMove(handle, { clientY: 2000, pointerId: 1 })
    expect(onResize).toHaveBeenLastCalledWith(0.85)
    fireEvent.pointerUp(handle, { pointerId: 1 })
    expect(onCommit).toHaveBeenCalledWith(0.85)
  })

  it('moves with the arrow keys and splits evenly again on Enter', async () => {
    const { handle, onCommit, onReset, user } = setup()
    handle.focus()
    await user.keyboard('{ArrowDown}')
    expect(onCommit).toHaveBeenLastCalledWith(0.55)
    await user.keyboard('{ArrowUp}')
    expect(onCommit).toHaveBeenLastCalledWith(0.45)
    await user.keyboard('{Home}')
    expect(onCommit).toHaveBeenLastCalledWith(0.15)
    await user.keyboard('{Enter}')
    expect(onReset).toHaveBeenCalled()
  })
})

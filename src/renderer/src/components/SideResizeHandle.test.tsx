import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SideResizeHandle } from './SideResizeHandle'

function setup(width = 320, edge: 'left' | 'right' = 'left') {
  const onResize = vi.fn()
  const onCommit = vi.fn()
  const onReset = vi.fn()
  render(
    <SideResizeHandle
      label="File panel width"
      edge={edge}
      width={width}
      min={220}
      max={() => 600}
      onResize={onResize}
      onCommit={onCommit}
      onReset={onReset}
    />
  )
  const handle = screen.getByRole('separator', { name: 'File panel width' })
  return { handle, onResize, onCommit, onReset, user: userEvent.setup() }
}

describe('SideResizeHandle', () => {
  it('says how wide the panel is and how wide it can get', () => {
    const { handle } = setup()
    expect(handle).toHaveAttribute('aria-orientation', 'vertical')
    expect(handle).toHaveAttribute('aria-valuenow', '320')
    expect(handle).toHaveAttribute('aria-valuemin', '220')
    expect(handle).toHaveAttribute('aria-valuemax', '600')
  })

  it('widens the panel when dragged left and keeps the width on release', () => {
    const { handle, onResize, onCommit } = setup()
    handle.setPointerCapture = vi.fn()
    handle.hasPointerCapture = vi.fn(() => true)
    handle.releasePointerCapture = vi.fn()
    fireEvent.pointerDown(handle, { button: 0, clientX: 500, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientX: 400, pointerId: 1 })
    expect(onResize).toHaveBeenLastCalledWith(420)
    fireEvent.pointerMove(handle, { clientX: 0, pointerId: 1 })
    expect(onResize).toHaveBeenLastCalledWith(600)
    fireEvent.pointerUp(handle, { pointerId: 1 })
    expect(onCommit).toHaveBeenCalledWith(600)
  })

  it('moves with the arrow keys and goes back to its own width on Enter', async () => {
    const { handle, onCommit, onReset, user } = setup()
    handle.focus()
    await user.keyboard('{ArrowLeft}')
    expect(onCommit).toHaveBeenLastCalledWith(344)
    await user.keyboard('{ArrowRight}')
    expect(onCommit).toHaveBeenLastCalledWith(296)
    await user.keyboard('{End}')
    expect(onCommit).toHaveBeenLastCalledWith(220)
    await user.keyboard('{Enter}')
    expect(onReset).toHaveBeenCalled()
  })

  it('gives the panel its own width back on a double-click', async () => {
    const { handle, onReset, user } = setup()
    await user.dblClick(handle)
    expect(onReset).toHaveBeenCalled()
  })

  it('on a panel on the left, widens when dragged right and with the right arrow', async () => {
    const { handle, onResize, onCommit, user } = setup(320, 'right')
    handle.setPointerCapture = vi.fn()
    handle.hasPointerCapture = vi.fn(() => true)
    handle.releasePointerCapture = vi.fn()
    fireEvent.pointerDown(handle, { button: 0, clientX: 300, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientX: 380, pointerId: 1 })
    expect(onResize).toHaveBeenLastCalledWith(400)
    fireEvent.pointerUp(handle, { pointerId: 1 })
    expect(onCommit).toHaveBeenLastCalledWith(400)
    handle.focus()
    await user.keyboard('{ArrowRight}')
    expect(onCommit).toHaveBeenLastCalledWith(344)
  })
})

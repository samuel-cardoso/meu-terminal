import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import styles from './SideResizeHandle.module.css'

/** Keyboard steps for the handle, in pixels. */
const STEP = 24

export interface SideResizeHandleProps {
  label: string
  /**
   * Which edge of its panel the handle sits on: `left` for a panel on the
   * right of the window (the file panel), `right` for one on the left (the
   * project list).
   */
  edge?: 'left' | 'right'
  /** The panel's width now, in pixels. */
  width: number
  min: number
  /** The widest the panel may be now; leaves room for the code beside it. */
  max: () => number
  /** While dragging: the width to draw. */
  onResize: (width: number) => void
  /** When the drag or key press ends: the width to keep. */
  onCommit: (width: number) => void
  /** Back to the panel's own width. */
  onReset: () => void
}

/**
 * The inner edge of a side panel: drag it away from the panel for a wider
 * panel, towards it for a narrower one, or use the arrow keys on it. A
 * double-click gives the panel its own width back.
 */
export function SideResizeHandle({
  label,
  edge = 'left',
  width,
  min,
  max,
  onResize,
  onCommit,
  onReset
}: SideResizeHandleProps) {
  const drag = useRef<{ startX: number; startWidth: number; last: number } | null>(null)
  const clamp = (value: number): number => Math.round(Math.max(min, Math.min(max(), value)))
  // A panel on the right grows as the pointer moves left, one on the left as it moves right.
  const grow = edge === 'left' ? -1 : 1

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startX: event.clientX, startWidth: width, last: width }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const start = drag.current
    if (!start) return
    start.last = clamp(start.startWidth + grow * (event.clientX - start.startX))
    onResize(start.last)
  }

  const stop = (event: PointerEvent<HTMLDivElement>): void => {
    const start = drag.current
    if (!start) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (start.last !== start.startWidth) onCommit(start.last)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    let next: number | null = null
    switch (event.key) {
      case 'ArrowLeft':
        next = width - grow * STEP
        break
      case 'ArrowRight':
        next = width + grow * STEP
        break
      case 'Home':
        next = max()
        break
      case 'End':
        next = min
        break
      case 'Enter':
        onReset()
        break
      default:
        return
    }
    event.preventDefault()
    event.stopPropagation()
    if (next !== null) {
      const value = clamp(next)
      onResize(value)
      onCommit(value)
    }
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={Math.max(min, max())}
      tabIndex={0}
      className={styles.handle}
      data-edge={edge}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  )
}

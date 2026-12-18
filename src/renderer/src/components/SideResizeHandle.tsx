import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import styles from './SideResizeHandle.module.css'

/** Keyboard steps for the handle, in pixels. */
const STEP = 24

export interface SideResizeHandleProps {
  label: string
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
 * The left edge of a panel on the right: drag it left for a wider panel,
 * right for a narrower one, or use the arrow keys on it. A double-click
 * gives the panel its own width back.
 */
export function SideResizeHandle({
  label,
  width,
  min,
  max,
  onResize,
  onCommit,
  onReset
}: SideResizeHandleProps) {
  const drag = useRef<{ startX: number; startWidth: number; last: number } | null>(null)
  const clamp = (value: number): number => Math.round(Math.max(min, Math.min(max(), value)))

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startX: event.clientX, startWidth: width, last: width }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const start = drag.current
    if (!start) return
    // The panel sits right of the handle, so moving left makes it wider.
    start.last = clamp(start.startWidth + start.startX - event.clientX)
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
        next = width + STEP
        break
      case 'ArrowRight':
        next = width - STEP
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
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  )
}

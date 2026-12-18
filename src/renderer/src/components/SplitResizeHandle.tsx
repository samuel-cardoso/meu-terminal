import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import styles from './SplitResizeHandle.module.css'

/** Keyboard steps for the handle, as a share of the height. */
const STEP = 0.05

export interface SplitResizeHandleProps {
  label: string
  /** The top pane's share of the height now, from 0 to 1. */
  ratio: number
  min: number
  max: number
  /** The height the two panes share, in px, read when a drag starts. */
  total: () => number
  /** While dragging: the share to draw. */
  onResize: (ratio: number) => void
  /** When the drag or key press ends: the share to keep. */
  onCommit: (ratio: number) => void
  /** Back to an even split. */
  onReset: () => void
}

/**
 * The line between two panes stacked on top of each other: drag it down
 * for a taller top pane, up for a shorter one, or use the arrow keys on it.
 * A double-click splits the height evenly again.
 */
export function SplitResizeHandle({
  label,
  ratio,
  min,
  max,
  total,
  onResize,
  onCommit,
  onReset
}: SplitResizeHandleProps) {
  const drag = useRef<{ startY: number; startRatio: number; height: number; last: number } | null>(
    null
  )
  const clamp = (value: number): number =>
    Math.round(Math.max(min, Math.min(max, value)) * 1000) / 1000

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    const height = total()
    if (height <= 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startY: event.clientY, startRatio: ratio, height, last: ratio }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const start = drag.current
    if (!start) return
    start.last = clamp(start.startRatio + (event.clientY - start.startY) / start.height)
    onResize(start.last)
  }

  const stop = (event: PointerEvent<HTMLDivElement>): void => {
    const start = drag.current
    if (!start) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (start.last !== start.startRatio) onCommit(start.last)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    let next: number | null = null
    switch (event.key) {
      case 'ArrowUp':
        next = ratio - STEP
        break
      case 'ArrowDown':
        next = ratio + STEP
        break
      case 'Home':
        next = min
        break
      case 'End':
        next = max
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
      aria-orientation="horizontal"
      aria-label={label}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuemin={Math.round(min * 100)}
      aria-valuemax={Math.round(max * 100)}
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

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { clampHeight, type HeightLimits } from './height'
import styles from './AgentsView.module.css'

/** Keyboard steps for the handle, in pixels. */
const STEP = 24

export interface ResizeHandleProps {
  label: string
  /** The panel's height now, in pixels. */
  height: () => number
  limits: () => HeightLimits
  onResize: (height: number) => void
  /** Back to the panel's own size. */
  onReset: () => void
  /** For aria-valuenow; null while the panel has its own size. */
  value: number | null
}

/**
 * The line above a bottom panel: drag it up for a taller panel, or use the
 * arrow keys on it. A double-click gives the panel its own size back.
 */
export function ResizeHandle({
  label,
  height,
  limits,
  onResize,
  onReset,
  value
}: ResizeHandleProps) {
  const drag = useRef<{ startY: number; startHeight: number } | null>(null)
  // Measured when the handle is used, for screen readers.
  const [bounds, setBounds] = useState<HeightLimits | null>(null)
  const measure = (): HeightLimits => {
    const next = limits()
    setBounds(next)
    return next
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    measure()
    drag.current = { startY: event.clientY, startHeight: height() }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const start = drag.current
    if (!start) return
    // The panel sits below the handle, so moving up makes it taller.
    onResize(clampHeight(start.startHeight + start.startY - event.clientY, limits()))
  }

  const stop = (event: PointerEvent<HTMLDivElement>): void => {
    if (!drag.current) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const now = height()
    let next: number | null = null
    switch (event.key) {
      case 'ArrowUp':
        next = now + STEP
        break
      case 'ArrowDown':
        next = now - STEP
        break
      case 'Home':
        next = Number.POSITIVE_INFINITY
        break
      case 'End':
        next = 0
        break
      case 'Enter':
        onReset()
        break
      default:
        return
    }
    event.preventDefault()
    // The view's own arrow keys choose rows; these belong to the handle.
    event.stopPropagation()
    if (next !== null) onResize(clampHeight(next, measure()))
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={label}
      aria-valuenow={value ?? undefined}
      aria-valuemin={bounds?.min}
      aria-valuemax={bounds ? Math.max(bounds.min, bounds.max) : undefined}
      tabIndex={0}
      className={styles.resizer}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  )
}

import { useId } from 'react'
import { useMessages } from '@renderer/i18n/use-messages'
import type { SessionStatus } from '@renderer/state/use-session'
import styles from './SessionBox.module.css'

interface SessionBoxProps {
  status: SessionStatus
  savedAt: number | null
  restore: boolean
  /** The save shortcut as people read it, e.g. ⌥⌘S. */
  shortcut: string
  onSave: () => void
  onRestoreChange: (restore: boolean) => void
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })

/**
 * The bottom of the project list: whether the session is saved, a button
 * to save it and whether the app opens with it, as in the prototype.
 */
export function SessionBox({
  status,
  savedAt,
  restore,
  shortcut,
  onSave,
  onRestoreChange
}: SessionBoxProps) {
  const t = useMessages()
  const headingId = useId()
  const restoreId = useId()
  const hintId = useId()
  const time = savedAt === null ? '' : timeFormat.format(savedAt)
  const text =
    status === 'failed'
      ? t.sessionSaveFailed
      : status === 'none'
        ? t.sessionNotSaved
        : status === 'saved'
          ? t.sessionSavedAt(time)
          : t.sessionChangedSince(time)

  return (
    <section className={styles.box} aria-labelledby={headingId}>
      <div className={styles.top}>
        <h3 id={headingId} className={styles.heading}>
          {t.sessionLabel}
        </h3>
        <p role="status" className={styles.status} data-status={status}>
          {status === 'saved' && <span aria-hidden="true">✓ </span>}
          {status === 'changed' && <span aria-hidden="true">● </span>}
          {text}
        </p>
      </div>
      <button
        type="button"
        className={styles.save}
        data-changed={status === 'changed' || status === 'none'}
        title={`${t.saveSession} (${shortcut})`}
        onClick={onSave}
      >
        <span>{t.saveSession}</span>
        <kbd className={styles.kbd}>{shortcut}</kbd>
      </button>
      <div className={styles.restore}>
        <input
          id={restoreId}
          type="checkbox"
          checked={restore}
          aria-describedby={hintId}
          onChange={(event) => {
            onRestoreChange(event.target.checked)
          }}
        />
        <label htmlFor={restoreId}>{t.sessionRestore}</label>
        <span id={hintId} className="visually-hidden">
          {t.sessionRestoreHint}
        </span>
      </div>
    </section>
  )
}

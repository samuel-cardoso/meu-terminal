import { useEffect, useId, useRef } from 'react'
import { useMessages } from '@renderer/i18n/use-messages'
import styles from './ProjectDialog.module.css'

interface HomeDialogProps {
  /** Open terminals in the home folder, which close when it leaves the list. */
  openTerminals: number
  onRemove: () => void
  onClose: () => void
}

/**
 * The home folder's ⋯: it has no name, color or group to edit, so all it
 * offers is leaving the list, as any project can.
 */
export function HomeDialog({ openTerminals, onRemove, onClose }: HomeDialogProps) {
  const t = useMessages()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className={styles.form}>
        <h2 id={titleId} className={styles.title}>
          {t.homeFolder}
        </h2>

        <div className={styles.field}>
          <span className={styles.label}>{t.folderLabel}</span>
          <span className={styles.path}>~</span>
        </div>

        <div className={styles.remove}>
          <button type="button" className={styles.danger} onClick={onRemove}>
            {t.removeProject}
          </button>
          <span className={styles.note}>
            {t.removeNote(openTerminals)} {t.homeBackNote}
          </span>
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {t.cancel}
          </button>
        </div>
      </div>
    </dialog>
  )
}

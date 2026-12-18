import { useId } from 'react'
import type { UpdateState } from '@shared/update'
import { useMessages } from '@renderer/i18n/use-messages'
import styles from './UpdateChip.module.css'

interface UpdateChipProps {
  state: UpdateState
  onDownload: () => void
  onRestart: () => void
  onOpenPage: () => void
}

/** The new version, at the bottom of the window: one press downloads it, the next restarts into it. */
export function UpdateChip({ state, onDownload, onRestart, onOpenPage }: UpdateChipProps) {
  const t = useMessages()
  const noteId = useId()
  if (state.kind === 'none') return null

  const note = (text: string) => (
    <span id={noteId} className="visually-hidden">
      {text}
    </span>
  )

  if (state.kind === 'available') {
    const text =
      state.blocked === 'location'
        ? t.updateLocationNote(state.version)
        : state.blocked === 'unsupported'
          ? t.updateUnsupportedNote(state.version)
          : t.updateAvailableNote(state.version)
    return (
      <span className={styles.root}>
        <button
          type="button"
          className={styles.chip}
          data-tone="accent"
          title={text}
          aria-describedby={noteId}
          onClick={state.blocked === null ? onDownload : onOpenPage}
        >
          <span aria-hidden="true" className={styles.dot} />
          {state.blocked === null ? t.updateTo(state.version) : t.updateDownload(state.version)}
        </button>
        {note(text)}
      </span>
    )
  }

  if (state.kind === 'downloading') {
    return (
      <span className={styles.root} role="status">
        <span className={styles.chip} data-busy="true">
          <span aria-hidden="true" className={styles.spinner} />
          {t.updateDownloading(state.version)}
        </span>
      </span>
    )
  }

  if (state.kind === 'ready') {
    const text = t.updateReadyNote(state.version)
    return (
      <span className={styles.root} role="status">
        <button
          type="button"
          className={styles.chip}
          data-tone="accent"
          title={text}
          aria-describedby={noteId}
          onClick={onRestart}
        >
          <span aria-hidden="true" className={styles.dot} />
          {t.updateRestart}
        </button>
        {note(text)}
      </span>
    )
  }

  const text = t.updateFailedNote[state.reason]
  return (
    <span className={styles.root}>
      <span className={styles.failed} role="alert" title={text}>
        {t.updateFailed(state.version)}
        <span className="visually-hidden">. {text}</span>
      </span>
      <button type="button" className={styles.chip} onClick={onDownload}>
        {t.updateRetry}
      </button>
      <button type="button" className={styles.chip} onClick={onOpenPage}>
        {t.updateOpenPage}
      </button>
    </span>
  )
}

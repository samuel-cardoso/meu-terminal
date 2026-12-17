import { useMessages } from '@renderer/i18n/use-messages'
import styles from './EmptyProject.module.css'

/** Shown when every terminal of the project on screen is closed. */
export function EmptyProject({ onNewTerminal }: { onNewTerminal: () => void }) {
  const t = useMessages()
  return (
    <div className={styles.empty}>
      <p className={styles.text}>{t.emptyProject}</p>
      <button type="button" className={styles.button} onClick={onNewTerminal}>
        {t.newTerminal} <kbd className={styles.kbd}>⌘T</kbd>
      </button>
    </div>
  )
}

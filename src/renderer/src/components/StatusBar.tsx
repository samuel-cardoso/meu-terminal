import type { FilesSnapshot } from '@shared/files'
import { useMessages } from '@renderer/i18n/use-messages'
import styles from './StatusBar.module.css'

interface StatusBarProps {
  name: string
  /** The folder as shown to people, with ~ for home. */
  path: string
  files: FilesSnapshot | undefined
}

const BranchIcon = () => (
  <svg
    aria-hidden="true"
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="6" cy="5" r="2.5" />
    <circle cx="6" cy="19" r="2.5" />
    <circle cx="18" cy="7" r="2.5" />
    <path d="M6 7.5v9M18 9.5c0 4-6 3.5-11 7" />
  </svg>
)

/** The line at the bottom: where you are and which branch you're on. */
export function StatusBar({ name, path, files }: StatusBarProps) {
  const t = useMessages()
  const changed = files?.changes.length ?? 0
  return (
    <footer className={styles.bar} aria-label={t.statusLabel}>
      <span className={styles.project}>
        <span aria-hidden="true" className={styles.dot} />
        {name}
      </span>
      <span className={styles.path} title={path}>
        {path}
      </span>
      <span className={styles.spacer} />
      {files?.branch && (
        <span className={styles.item} aria-label={t.branchLabel(files.branch)}>
          <BranchIcon />
          <span aria-hidden="true">{files.branch}</span>
        </span>
      )}
      {files?.git && changed > 0 && (
        <span className={styles.changed}>{t.filesChangedCount(changed)}</span>
      )}
    </footer>
  )
}

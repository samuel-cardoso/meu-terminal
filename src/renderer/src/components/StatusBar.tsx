import type { ReactNode } from 'react'
import type { FilesSnapshot } from '@shared/files'
import { useMessages } from '@renderer/i18n/use-messages'
import type { CodeTabView } from '@renderer/state/code'
import styles from './StatusBar.module.css'

interface StatusBarProps {
  files: FilesSnapshot | undefined
  /** The code tab on screen, if any: where the cursor is and whether it's saved. */
  editor?: CodeTabView | null
  /** The model and plan limits chip, at the right end. */
  usage?: ReactNode
  /** The new version's chip, just before the limits. */
  update?: ReactNode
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

/**
 * The line at the bottom, kept short: the branch, where the cursor is in
 * code, a new version when there is one, and the agent's plan limits.
 */
export function StatusBar({ files, editor, usage, update }: StatusBarProps) {
  const t = useMessages()
  return (
    <footer className={styles.bar} aria-label={t.statusLabel}>
      {files?.branch && (
        <span className={styles.item}>
          <BranchIcon />
          <span className="visually-hidden">{t.branchLabel(files.branch)}</span>
          <span aria-hidden="true">{files.branch}</span>
        </span>
      )}
      <span className={styles.spacer} />
      {editor && (
        <>
          <span className={styles.item}>{t.codeCursor(editor.line, editor.column)}</span>
          {editor.save && (
            <span
              className={styles.item}
              data-save={editor.save}
              role={editor.save === 'failed' || editor.save === 'gone' ? 'alert' : undefined}
            >
              {t.codeSave[editor.save]}
            </span>
          )}
        </>
      )}
      {update}
      {usage}
    </footer>
  )
}

import { useMessages } from '@renderer/i18n/use-messages'
import styles from './OpenAsProjectButton.module.css'
import iconStyles from './IconButton.module.css'

/** A folder with an arrow going in: open this folder as a project. */
const OpenFolderIcon = () => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" />
    <path d="M10 13.5h5M13 11l2 2.5-2 2.5" />
  </svg>
)

/**
 * In the home folder, once its terminal is in a folder: opens that folder's
 * project (adding it to the list first if it isn't there), and takes the
 * terminal along.
 */
export function OpenAsProjectButton({
  folderName,
  saved,
  onOpen
}: {
  folderName: string
  /** Whether the folder is already a project in the list. */
  saved: boolean
  onOpen: () => void
}) {
  const t = useMessages()
  const tip = saved ? t.openAsProjectSaved(folderName) : t.openAsProjectNew(folderName)
  return (
    <button
      type="button"
      className={`${styles.button} ${iconStyles.tip}`}
      aria-label={tip}
      data-tip={tip}
      onClick={onOpen}
    >
      <OpenFolderIcon />
      <span>{t.openAsProject}</span>
    </button>
  )
}

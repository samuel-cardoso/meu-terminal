import { useMessages } from '@renderer/i18n/use-messages'
import styles from './IconButton.module.css'

/** A folder with a plus: adds a project. */
const NewProjectIcon = () => (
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
    <path d="M12 11v5M9.5 13.5h5" />
  </svg>
)

/** ⌘O in a button: adds a project. */
export function NewProjectButton({ onAdd }: { onAdd: () => void }) {
  const t = useMessages()
  return (
    <button
      type="button"
      className={`${styles.toggle} ${styles.tip}`}
      aria-label={t.addProject}
      data-tip={`${t.addProject} (⌘O)`}
      onClick={onAdd}
    >
      <NewProjectIcon />
    </button>
  )
}

import { useStore } from 'zustand'
import { useMessages } from '@renderer/i18n/use-messages'
import { useSettingsStore } from '@renderer/state/settings-context'
import { FILES_PANEL_ID } from './files-panel-id'
import styles from './IconButton.module.css'

const PanelIcon = () => (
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
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M15 4v16" />
  </svg>
)

/** ⌘E in a button: shows or hides the file panel. */
export function FilesToggle() {
  const t = useMessages()
  const store = useSettingsStore()
  const open = useStore(store, (state) => state.settings.filesOpen)
  const toggleFiles = useStore(store, (state) => state.toggleFiles)
  const label = open ? t.hideFiles : t.showFiles

  return (
    <button
      type="button"
      className={`${styles.toggle} ${styles.tip}`}
      aria-label={label}
      data-tip={`${label} (⌘E)`}
      data-tip-side="end"
      aria-expanded={open}
      aria-controls={open ? FILES_PANEL_ID : undefined}
      onClick={() => {
        void toggleFiles().catch(() => undefined)
      }}
    >
      <PanelIcon />
    </button>
  )
}

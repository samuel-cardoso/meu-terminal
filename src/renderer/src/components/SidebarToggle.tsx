import { useStore } from 'zustand'
import { useMessages } from '@renderer/i18n/use-messages'
import { useSettingsStore } from '@renderer/state/settings-context'
import { SIDEBAR_ID } from './sidebar-id'
import styles from './IconButton.module.css'

const SidebarIcon = () => (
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
    <path d="M9 4v16" />
  </svg>
)

/** ⌘B in a button: shows or hides the project list. */
export function SidebarToggle() {
  const t = useMessages()
  const store = useSettingsStore()
  const open = useStore(store, (state) => state.settings.sidebarOpen)
  const toggleSidebar = useStore(store, (state) => state.toggleSidebar)
  const label = open ? t.hideSidebar : t.showSidebar

  return (
    <button
      type="button"
      className={`${styles.toggle} ${styles.tip}`}
      aria-label={label}
      data-tip={`${label} (⌘B)`}
      aria-expanded={open}
      aria-controls={open ? SIDEBAR_ID : undefined}
      onClick={() => {
        void toggleSidebar().catch(() => undefined)
      }}
    >
      <SidebarIcon />
    </button>
  )
}

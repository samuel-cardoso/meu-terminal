import { useStore } from 'zustand'
import { useMessages } from '@renderer/i18n/use-messages'
import { useSettingsStore } from '@renderer/state/settings-context'
import styles from './ThemeToggle.module.css'

const MoonIcon = () => (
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
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
)

const SunIcon = () => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
)

export function ThemeToggle() {
  const t = useMessages()
  const store = useSettingsStore()
  const theme = useStore(store, (state) => state.settings.theme)
  const toggleTheme = useStore(store, (state) => state.toggleTheme)
  const label = theme === 'dark' ? t.switchToLight : t.switchToDark

  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={label}
      title={label}
      onClick={() => {
        void toggleTheme().catch(() => undefined)
      }}
    >
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}

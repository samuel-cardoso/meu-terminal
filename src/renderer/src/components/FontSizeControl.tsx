import { useStore } from 'zustand'
import { TERMINAL_FONT_SIZE } from '@shared/settings'
import { useMessages } from '@renderer/i18n/use-messages'
import { useSettingsStore } from '@renderer/state/settings-context'
import styles from './FontSizeControl.module.css'

/** A− / A+ for the terminal text. Same as ⌘− and ⌘= in the menu. */
export function FontSizeControl() {
  const t = useMessages()
  const store = useSettingsStore()
  const size = useStore(store, (state) => state.settings.terminalFontSize)
  const step = useStore(store, (state) => state.stepTerminalFontSize)

  return (
    <div className={styles.group} role="group" aria-label={t.textSize(size)}>
      <button
        type="button"
        className={styles.button}
        // The name starts with what the button shows, for voice control.
        aria-label={`A−, ${t.smallerText}`}
        title={t.smallerText}
        disabled={size <= TERMINAL_FONT_SIZE.min}
        onClick={() => {
          void step(-1).catch(() => undefined)
        }}
      >
        A−
      </button>
      <span className={styles.value} aria-hidden="true">
        {size}
      </span>
      <button
        type="button"
        className={styles.button}
        aria-label={`A+, ${t.biggerText}`}
        title={t.biggerText}
        disabled={size >= TERMINAL_FONT_SIZE.max}
        onClick={() => {
          void step(1).catch(() => undefined)
        }}
      >
        A+
      </button>
    </div>
  )
}

import { useMessages } from '@renderer/i18n/use-messages'
import type { ProjectView } from '@renderer/state/servers'
import styles from './ViewSwitch.module.css'

interface ViewSwitchProps {
  view: ProjectView
  /** Projects whose server is up show a dot on the Server button. */
  serverUp: boolean
  onChange: (view: ProjectView) => void
}

/** Server | Terminal | Split, as in the prototype. Each button says its shortcut. */
export function ViewSwitch({ view, serverUp, onChange }: ViewSwitchProps) {
  const t = useMessages()
  const options: { value: ProjectView; label: string; keys: string }[] = [
    { value: 'server', label: t.viewServer, keys: '⌥⌘1' },
    { value: 'terminal', label: t.viewTerminal, keys: '⌥⌘2' },
    { value: 'split', label: t.viewSplit, keys: '⌘D' }
  ]
  return (
    <div className={styles.bar}>
      <div className={styles.switch} role="group" aria-label={t.viewLabel}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={styles.option}
            aria-pressed={view === option.value}
            title={`${option.label} (${option.keys})`}
            onClick={() => {
              onChange(option.value)
            }}
          >
            {option.value === 'server' && serverUp && (
              <span aria-hidden="true" className={styles.dot} />
            )}
            {option.label}
            {option.value === 'server' && serverUp && (
              <span className="visually-hidden">, {t.serverRunningDot}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

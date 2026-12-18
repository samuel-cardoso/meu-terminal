import { useMessages } from '@renderer/i18n/use-messages'
import type { ProjectView } from '@renderer/state/servers'
import styles from './ViewSwitch.module.css'

interface ViewSwitchProps {
  view: ProjectView
  /** Projects whose server is up show a dot on the Server button. */
  serverUp: boolean
  /** Agents waiting for an answer show as a count on the Agents button. */
  agentsWaiting?: number
  onChange: (view: ProjectView) => void
}

/** Server | Terminal | Split, as in the prototype. Each button says its shortcut. */
export function ViewSwitch({ view, serverUp, agentsWaiting = 0, onChange }: ViewSwitchProps) {
  const t = useMessages()
  const options: { value: ProjectView; label: string; keys: string }[] = [
    { value: 'server', label: t.viewServer, keys: '⌥⌘1' },
    { value: 'terminal', label: t.viewTerminal, keys: '⌥⌘2' },
    { value: 'split', label: t.viewSplit, keys: '⌘D' },
    { value: 'agents', label: t.viewAgents, keys: '⌥⌘3' }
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
            {option.value === 'agents' && agentsWaiting > 0 && (
              <span className={styles.waiting}>
                <span aria-hidden="true">{agentsWaiting}</span>
                <span className="visually-hidden">, {t.agentsWaitingCount(agentsWaiting)}</span>
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

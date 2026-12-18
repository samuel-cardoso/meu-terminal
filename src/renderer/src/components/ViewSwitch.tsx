import type { ReactNode } from 'react'
import { useMessages } from '@renderer/i18n/use-messages'
import type { ProjectView } from '@renderer/state/servers'
import buttons from './IconButton.module.css'
import styles from './ViewSwitch.module.css'

interface ViewSwitchProps {
  view: ProjectView
  /** Projects whose server is up show a dot on the Server button. */
  serverUp: boolean
  /** Agents waiting for an answer show as a count on the Agents button. */
  agentsWaiting?: number
  onChange: (view: ProjectView) => void
}

const Icon = ({ children }: { children: ReactNode }) => (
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
    {children}
  </svg>
)

const ICONS: Record<ProjectView, ReactNode> = {
  // Two stacked server units, each with its light.
  server: (
    <Icon>
      <rect x="3" y="4" width="18" height="7" rx="2" />
      <rect x="3" y="13" width="18" height="7" rx="2" />
      <path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6" />
    </Icon>
  ),
  // A window with a prompt.
  terminal: (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m7 9 3 3-3 3M13 15h4" />
    </Icon>
  ),
  // The server above the terminal, as the split view lays them out.
  split: (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 11h18M7 15l2 1.5L7 18" />
    </Icon>
  ),
  // A small robot head.
  agents: (
    <Icon>
      <rect x="4" y="8" width="16" height="12" rx="3" />
      <path d="M12 8V5M9 13v1M15 13v1M10 17h4" />
      <circle cx="12" cy="4" r="1" />
    </Icon>
  )
}

/**
 * Server, Terminal, Split and Agents as icons in the title bar. Each has
 * a tooltip with its name and shortcut, and its name for screen readers.
 */
export function ViewSwitch({ view, serverUp, agentsWaiting = 0, onChange }: ViewSwitchProps) {
  const t = useMessages()
  const options: { value: ProjectView; label: string; keys: string }[] = [
    { value: 'server', label: t.viewServer, keys: '⌥⌘1' },
    { value: 'terminal', label: t.viewTerminal, keys: '⌥⌘2' },
    { value: 'split', label: t.viewSplit, keys: '⌘D' },
    { value: 'agents', label: t.viewAgents, keys: '⌥⌘3' }
  ]
  return (
    <div className={styles.switch} role="group" aria-label={t.viewLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`${styles.option} ${buttons.tip}`}
          aria-pressed={view === option.value}
          data-tip={`${option.label} (${option.keys})`}
          onClick={() => {
            onChange(option.value)
          }}
        >
          {ICONS[option.value]}
          <span className="visually-hidden">{option.label}</span>
          {option.value === 'server' && serverUp && (
            <>
              <span aria-hidden="true" className={styles.dot} />
              <span className="visually-hidden">, {t.serverRunningDot}</span>
            </>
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
  )
}

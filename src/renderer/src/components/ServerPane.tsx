import { useEffect, useId, useState } from 'react'
import type { Project } from '@shared/projects'
import { parseServerCommand } from '@shared/server'
import type { Theme } from '@shared/settings'
import { projectColors } from '@shared/theme/tokens'
import { useMessages } from '@renderer/i18n/use-messages'
import { isServerUp, type ServerRun } from '@renderer/state/servers'
import { TerminalView } from '@renderer/terminal/TerminalView'
import styles from './ServerPane.module.css'

export interface ServerPaneProps {
  project: Project
  server: ServerRun | undefined
  /** On screen now (its project is shown and the view includes the server). */
  active: boolean
  theme: Theme
  fontSize: number
  onStart: (command: string) => void
  onStop: () => void
  onRestart: () => void
  onEdit: () => void
  /** Called by the running terminal as the process moves along. */
  onStarted: (run: number, ptyId: string) => void
  onOutput: (run: number, data: string) => void
  onExited: (run: number, exitCode: number) => void
  onFailed: (run: number) => void
}

const PlayIcon = () => (
  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
    <path d="M7 4.5v15l13-7.5z" />
  </svg>
)
const StopIcon = () => (
  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
    <rect x="5" y="5" width="14" height="14" rx="2" />
  </svg>
)
const RestartIcon = () => (
  <svg
    aria-hidden="true"
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M20 11a8 8 0 1 0-2.3 5.7" />
    <path d="M20 4v7h-7" />
  </svg>
)
const OpenIcon = () => (
  <svg
    aria-hidden="true"
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M14 4h6v6" />
    <path d="M20 4l-9 9" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
)

/**
 * A project's dev server: its command, Start/Stop/Restart, the address it
 * prints and its output. Before the first start it asks for the command,
 * suggested from package.json.
 */
export function ServerPane({
  project,
  server,
  active,
  theme,
  fontSize,
  onStart,
  onStop,
  onRestart,
  onEdit,
  onStarted,
  onOutput,
  onExited,
  onFailed
}: ServerPaneProps) {
  const t = useMessages()
  const commandId = useId()
  const hintId = useId()
  const [draft, setDraft] = useState(project.serverCommand ?? '')
  const [suggested, setSuggested] = useState(false)
  const saved = project.serverCommand
  const up = isServerUp(server)
  const status = server?.status ?? 'stopped'

  // No command yet: offer what package.json suggests.
  useEffect(() => {
    if (saved !== undefined) return
    let current = true
    window.meuTerminal.server
      .suggest(project.id)
      .then((suggestion) => {
        if (current && suggestion) {
          setDraft((value) => (value === '' ? suggestion : value))
          setSuggested(true)
        }
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [project.id, saved])

  const draftCommand = parseServerCommand(draft)
  const command = saved ?? draftCommand

  return (
    <div className={styles.pane} hidden={!active} data-status={status}>
      <header className={styles.header}>
        <span className={styles.status}>
          <span aria-hidden="true" className={styles.dot} data-status={status} />
          <span className={styles.title}>{t.serverTitle}</span>
          <span className={styles.state} role="status">
            {t.serverStatus[status]}
          </span>
        </span>
        {saved !== undefined && (
          <button
            type="button"
            className={styles.command}
            title={t.editServerCommand}
            aria-label={`${t.editServerCommand}: ${saved}`}
            onClick={onEdit}
          >
            {saved}
          </button>
        )}
        {server?.url && (
          <span className={styles.url}>
            <span className={styles.urlLabel}>Local</span> {server.url}
          </span>
        )}
        <span className={styles.actions}>
          {up ? (
            <button
              type="button"
              className={styles.button}
              onClick={onStop}
              disabled={status === 'stopping'}
            >
              <StopIcon /> {t.serverStop}
            </button>
          ) : (
            saved !== undefined && (
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  onStart(saved)
                }}
              >
                <PlayIcon /> {t.serverStart}
              </button>
            )
          )}
          {saved !== undefined && (
            <button
              type="button"
              className={styles.button}
              onClick={onRestart}
              disabled={status === 'stopping'}
            >
              <RestartIcon /> {t.serverRestart}
            </button>
          )}
          {server?.url && (
            <button
              type="button"
              className={styles.button}
              aria-label={t.serverOpenLabel(server.url)}
              onClick={() => {
                if (server.url)
                  void window.meuTerminal.openExternal(server.url).catch(() => undefined)
              }}
            >
              <OpenIcon /> {t.serverOpen}
            </button>
          )}
        </span>
      </header>

      <div className={styles.body}>
        {server ? (
          <TerminalView
            key={`${project.id}:${String(server.run)}`}
            tabKey={`server-${project.id}-${String(server.run)}`}
            label={t.serverLabel(project.name)}
            active={active}
            autoFocus={false}
            theme={theme}
            fontSize={fontSize}
            cursorColor={projectColors[project.color][theme]}
            start={(size) => window.meuTerminal.server.start(project.id, size)}
            onStarted={(ptyId) => {
              onStarted(server.run, ptyId)
            }}
            onOutput={(data) => {
              onOutput(server.run, data)
            }}
            keepOnExit
            exitMessage={t.serverExited}
            failMessage={t.serverFailed}
            onExit={(_key, code) => {
              onExited(server.run, code)
            }}
            onFailed={() => {
              onFailed(server.run)
            }}
          />
        ) : saved === undefined ? (
          <form
            className={styles.setup}
            onSubmit={(event) => {
              event.preventDefault()
              if (draftCommand) onStart(draftCommand)
            }}
          >
            <p className={styles.note}>{t.serverNoCommand}</p>
            <label htmlFor={commandId} className={styles.label}>
              {t.serverCommandLabel}
            </label>
            <div className={styles.row}>
              <input
                id={commandId}
                className={styles.input}
                value={draft}
                placeholder={t.serverCommandPlaceholder}
                maxLength={500}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                aria-describedby={hintId}
                onChange={(event) => {
                  setDraft(event.target.value)
                  setSuggested(false)
                }}
              />
              <button type="submit" className={styles.primary} disabled={!command}>
                <PlayIcon /> {t.serverStart}
              </button>
            </div>
            <span id={hintId} className={styles.hint}>
              {suggested ? `${t.serverSuggested} ` : ''}
              {t.serverCommandHint}
            </span>
          </form>
        ) : (
          <div className={styles.setup}>
            <p className={styles.note}>{t.serverStoppedNote}</p>
          </div>
        )}
      </div>
    </div>
  )
}

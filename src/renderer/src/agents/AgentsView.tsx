import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject
} from 'react'
import { AGENT_TIMELINE_MS, type AgentAnswer } from '@shared/agents'
import { useMessages } from '@renderer/i18n/use-messages'
import { formatAgo } from './format'
import type { HeightLimits } from './height'
import { ResizeHandle } from './ResizeHandle'
import { relativeTo, type AgentRow } from './rows'
import styles from './AgentsView.module.css'

export type AgentsLayout = 'table' | 'timeline'

export interface AgentsViewProps {
  rows: readonly AgentRow[]
  /** A group's whole team: rows come from several projects. */
  team: boolean
  /** What the view shows, e.g. "Agents of aurora-api". */
  label: string
  /** On screen: takes the keyboard focus and keeps the clock running. */
  active: boolean
  /** "See the Nebula team", in one project's view of a grouped project. */
  teamButton?: { label: string; onClick: () => void } | undefined
  onAnswer: (row: AgentRow, answer: AgentAnswer) => void
  onOpenFile: (row: AgentRow, path: string) => void
  onOpenTerminal: (row: AgentRow) => void
  /** The terminal's text size; the view follows A−/A+ like the file tree. */
  fontSize?: number
  /** For tests: a fixed clock. */
  now?: number
}

/** Ticks once a second while running, so "12 s ago" stays true. */
function useNow(running: boolean, fixed: number | undefined): number {
  const [now, setNow] = useState(() => fixed ?? Date.now())
  useEffect(() => {
    if (!running || fixed !== undefined) return
    const timer = setInterval(() => {
      setNow(Date.now())
    }, 1000)
    return () => {
      clearInterval(timer)
    }
  }, [running, fixed])
  return fixed ?? now
}

const clock = (at: number): string =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

const GLYPH = { working: '●', waiting: '◆', idle: '○' } as const

/** The details panel never gets smaller than this, nor leaves the list less. */
/** Steps listed under "Latest steps", newest first. */
const EVENTS_SHOWN = 30

const DETAIL_MIN = 96
const LIST_MIN = 120

/**
 * The agents running in a project (or a group's team): a table of who is
 * doing what, a timeline of the last minutes, and the chosen agent's
 * question, files and steps. Answering never leaves the screen.
 */
export function AgentsView({
  rows: liveRows,
  team,
  label,
  active,
  teamButton,
  onAnswer,
  onOpenFile,
  onOpenTerminal,
  fontSize = 16,
  now: fixedNow
}: AgentsViewProps) {
  const t = useMessages()
  const headingId = useId()
  const section = useRef<HTMLElement>(null)
  const [layout, setLayout] = useState<AgentsLayout>('table')
  // Paused: the view holds still so you can read; the agents go on.
  const [frozen, setFrozen] = useState<readonly AgentRow[] | null>(null)
  const rows = frozen ?? liveRows
  const now = useNow(active && frozen === null, fixedNow)
  const [chosen, setChosen] = useState<string | null>(null)
  // Dragged by the person; null keeps the panel's own size.
  const [detailHeight, setDetailHeight] = useState<number | null>(null)
  const detailBox = useRef<HTMLDivElement>(null)
  const bodyBox = useRef<HTMLDivElement>(null)

  const detailLimits = (): HeightLimits => {
    const panel = detailBox.current?.offsetHeight ?? 0
    const list = bodyBox.current?.offsetHeight ?? 0
    return { min: DETAIL_MIN, max: panel + list - LIST_MIN }
  }

  const waiting = rows.filter((row) => row.info.status === 'waiting')
  const working = rows.filter((row) => row.info.status === 'working').length
  const idle = rows.filter((row) => row.info.status === 'idle').length
  const selected = rows.find((row) => row.info.ptyId === chosen) ?? waiting[0] ?? rows[0] ?? null

  useEffect(() => {
    if (active) section.current?.focus({ preventScroll: true })
  }, [active])

  const choose = (row: AgentRow | undefined): void => {
    if (row) setChosen(row.info.ptyId)
  }

  const nextWaiting = (): void => {
    if (waiting.length === 0) return
    const index = waiting.findIndex((row) => row === selected)
    choose(waiting[(index + 1) % waiting.length])
  }

  const togglePause = (): void => {
    setFrozen((current) => (current ? null : liveRows))
  }

  const answer = (value: AgentAnswer): void => {
    if (selected?.info.status === 'waiting') onAnswer(selected, value)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, [contenteditable="true"]')) return
    const index = selected ? rows.indexOf(selected) : -1
    let handled = true
    switch (event.key) {
      case 'ArrowDown':
        choose(rows[Math.min(rows.length - 1, index + 1)])
        break
      case 'ArrowUp':
        choose(rows[Math.max(0, index - 1)])
        break
      case 's':
      case 'S':
        answer('yes')
        break
      case 'n':
      case 'N':
        answer('no')
        break
      case 'r':
      case 'R':
        nextWaiting()
        break
      case 't':
      case 'T':
        setLayout((current) => (current === 'table' ? 'timeline' : 'table'))
        break
      case ' ':
        togglePause()
        break
      default:
        handled = false
    }
    if (handled) event.preventDefault()
  }

  const statusLine = (
    <span className="visually-hidden" aria-live="polite">
      {waiting.length > 0 ? t.agentsWaitingCount(waiting.length) : t.agentsNobodyWaiting}
    </span>
  )

  if (rows.length === 0) {
    return (
      <section
        ref={section}
        className={styles.view}
        aria-labelledby={headingId}
        tabIndex={-1}
        hidden={!active}
        style={{ fontSize: Math.max(13, fontSize - 2) }}
      >
        <div className={styles.empty}>
          <h2 id={headingId} className={styles.title}>
            {label}
          </h2>
          <p className={styles.emptyLead}>{t.agentsNone}</p>
          <p className={styles.muted}>{team ? t.agentsNoneTeamHint : t.agentsNoneHint}</p>
          {teamButton && (
            <button type="button" className={styles.button} onClick={teamButton.onClick}>
              {teamButton.label}
            </button>
          )}
        </div>
        {statusLine}
      </section>
    )
  }

  return (
    <section
      ref={section}
      className={styles.view}
      aria-labelledby={headingId}
      tabIndex={-1}
      hidden={!active}
      onKeyDown={onKeyDown}
    >
      <header className={styles.header}>
        <h2 id={headingId} className={styles.title}>
          {label}
        </h2>
        <span className={styles.working}>● {t.agentsWorkingCount(working)}</span>
        <span className={styles.muted}>○ {t.agentsIdleCount(idle)}</span>
        {waiting.length > 0 ? (
          <button type="button" className={styles.waitingButton} onClick={nextWaiting}>
            ◆ {t.agentsGoWaiting(waiting.length)}
            <kbd className={styles.key}>r</kbd>
          </button>
        ) : (
          <span className={styles.muted}>◆ {t.agentsNobodyWaiting}</span>
        )}
        {teamButton && (
          <button type="button" className={styles.button} onClick={teamButton.onClick}>
            {teamButton.label}
          </button>
        )}
        <span className={styles.spacer} />
        {frozen && <span className={styles.paused}>{t.agentsPaused}</span>}
        <div role="group" aria-label={t.agentsLayoutLabel} className={styles.segmented}>
          {(
            [
              ['table', t.agentsTable],
              ['timeline', t.agentsTimeline]
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              className={styles.segment}
              aria-pressed={layout === value}
              onClick={() => {
                setLayout(value)
              }}
            >
              {text}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.button}
          aria-pressed={frozen !== null}
          onClick={togglePause}
        >
          {frozen ? t.agentsResume : t.agentsPause}
        </button>
      </header>
      {statusLine}

      <div ref={bodyBox} className={styles.body}>
        {layout === 'table' ? (
          <AgentTable
            rows={rows}
            team={team}
            selected={selected}
            now={now}
            onChoose={choose}
            onOpen={onOpenTerminal}
          />
        ) : (
          <AgentTimeline rows={rows} selected={selected} now={now} onChoose={choose} />
        )}
      </div>

      {selected && (
        <ResizeHandle
          label={t.agentsResizeDetail}
          height={() => detailBox.current?.offsetHeight ?? DETAIL_MIN}
          limits={detailLimits}
          onResize={setDetailHeight}
          onReset={() => {
            setDetailHeight(null)
          }}
          value={detailHeight}
        />
      )}
      {selected && (
        <AgentDetail
          box={detailBox}
          height={detailHeight}
          row={selected}
          now={now}
          onAnswer={(value) => {
            onAnswer(selected, value)
          }}
          onOpenFile={(path) => {
            onOpenFile(selected, path)
          }}
          onOpenTerminal={() => {
            onOpenTerminal(selected)
          }}
        />
      )}
      <p className={styles.keys} aria-hidden="true">
        {t.agentsKeys}
      </p>
    </section>
  )
}

function AgentName({ row }: { row: AgentRow }) {
  const t = useMessages()
  const status = row.info.status
  return (
    <span className={styles.name} data-status={status}>
      <span aria-hidden="true" className={styles.glyph}>
        {GLYPH[status]}
      </span>
      {row.name}
      <span className="visually-hidden">, {t.agentsStatus[status]}</span>
    </span>
  )
}

function AgentTable({
  rows,
  team,
  selected,
  now,
  onChoose,
  onOpen
}: {
  rows: readonly AgentRow[]
  team: boolean
  selected: AgentRow | null
  now: number
  onChoose: (row: AgentRow) => void
  onOpen: (row: AgentRow) => void
}) {
  const t = useMessages()
  return (
    <div className={styles.table} data-team={team}>
      <div className={styles.columns} aria-hidden="true">
        <span>{t.agentsColAgent}</span>
        {team && <span>{t.agentsColProject}</span>}
        <span>{t.agentsColNow}</span>
        <span className={styles.number}>{t.agentsColFiles}</span>
        <span className={styles.number}>{t.agentsColLast}</span>
      </div>
      <ul className={styles.rows}>
        {rows.map((row) => {
          const { info } = row
          const doing = info.question ?? info.events.at(-1)?.text ?? info.task ?? t.agentsNoTask
          return (
            <li key={info.ptyId}>
              <button
                type="button"
                className={styles.row}
                data-status={info.status}
                aria-pressed={row === selected}
                onClick={() => {
                  onChoose(row)
                }}
                onDoubleClick={() => {
                  onOpen(row)
                }}
              >
                <span className={styles.who}>
                  <AgentName row={row} />
                  <span className={styles.sub}>{row.tabTitle}</span>
                </span>
                {team && (
                  <span
                    className={styles.project}
                    style={{
                      color: row.project ? `var(--project-${row.project.color})` : undefined
                    }}
                  >
                    {row.project?.name ?? '~'}
                  </span>
                )}
                <span className={styles.doing}>{doing}</span>
                <span className={styles.number}>{info.files.length}</span>
                <span className={styles.number}>{formatAgo(now - info.lastActivityAt, t)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function AgentTimeline({
  rows,
  selected,
  now,
  onChoose
}: {
  rows: readonly AgentRow[]
  selected: AgentRow | null
  now: number
  onChoose: (row: AgentRow) => void
}) {
  const t = useMessages()
  const start = now - AGENT_TIMELINE_MS
  const at = (time: number): string =>
    `${String(Math.min(100, Math.max(0, ((time - start) / AGENT_TIMELINE_MS) * 100)))}%`
  const marks = [10, 5, 0].map((minutes) => ({
    minutes,
    left: `${String(100 - minutes * 10)}%`
  }))
  return (
    <div className={styles.timeline} role="group" aria-label={t.agentsTimelineLabel}>
      <div className={styles.scale} aria-hidden="true">
        {marks.map((mark) => (
          <span key={mark.minutes} style={{ left: mark.left }}>
            {mark.minutes === 0 ? t.agentsNow : `−${String(mark.minutes)} min`}
          </span>
        ))}
      </div>
      {rows.map((row) => (
        <div key={row.info.ptyId} className={styles.lane} data-status={row.info.status}>
          <button
            type="button"
            className={styles.laneName}
            aria-pressed={row === selected}
            onClick={() => {
              onChoose(row)
            }}
          >
            <AgentName row={row} />
          </button>
          <div className={styles.track} aria-hidden="true">
            <span
              className={styles.span}
              style={{
                left: at(Math.max(row.info.startedAt, start)),
                right: '0%'
              }}
            />
            {row.info.events.map((event, index) => (
              <span
                key={`${String(event.at)}-${String(index)}`}
                className={styles.tick}
                style={{ left: at(event.at) }}
                title={`${clock(event.at)} · ${event.text}`}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function AgentDetail({
  box,
  height,
  row,
  now,
  onAnswer,
  onOpenFile,
  onOpenTerminal
}: {
  box: RefObject<HTMLDivElement | null>
  /** Set by dragging the line above; null is the panel's own size. */
  height: number | null
  row: AgentRow
  now: number
  onAnswer: (answer: AgentAnswer) => void
  onOpenFile: (path: string) => void
  onOpenTerminal: () => void
}) {
  const t = useMessages()
  const { info } = row
  const files = info.files.map((file) => ({
    file,
    path: row.project ? relativeTo(file, row.project.path) : null
  }))
  let question: ReactNode = null
  if (info.status === 'waiting' && info.question) {
    question = (
      <div className={styles.question} role="group" aria-label={t.agentsStatus.waiting}>
        <p className={styles.questionLead}>◆ {t.agentsQuestion(clock(info.waitingSince ?? now))}</p>
        <p className={styles.questionText}>{info.question}</p>
        <div className={styles.answers}>
          <button
            type="button"
            className={styles.yes}
            onClick={() => {
              onAnswer('yes')
            }}
          >
            {t.agentsYes}
            <kbd className={styles.key}>s</kbd>
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              onAnswer('no')
            }}
          >
            {t.agentsNo}
            <kbd className={styles.key}>n</kbd>
          </button>
        </div>
      </div>
    )
  }
  return (
    <div
      ref={box}
      className={styles.detail}
      // A dragged height still leaves the list some room when the window shrinks.
      style={
        height === null
          ? undefined
          : { height, maxHeight: `calc(100% - ${String(LIST_MIN + 80)}px)` }
      }
    >
      <div className={styles.taskLine}>
        <span className={styles.muted}>{t.agentsTaskOf(row.name)}</span>
        <span className={styles.task}>{info.task ?? t.agentsNoTask}</span>
        <span className={styles.spacer} />
        <button type="button" className={styles.button} onClick={onOpenTerminal}>
          {t.agentsOpenTerminal}
        </button>
      </div>
      {question}
      <div className={styles.columnsTwo}>
        <div className={styles.list}>
          <h3 className={styles.listTitle}>
            {t.agentsFiles} · {info.files.length}
          </h3>
          {files.length === 0 && <p className={styles.muted}>{t.agentsNoFiles}</p>}
          <ul>
            {files.map(({ file, path }) => (
              <li key={file}>
                {path === null ? (
                  <span className={styles.fileOutside} title={file}>
                    {file} <span className={styles.muted}>({t.agentsOutside})</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    className={styles.file}
                    title={path}
                    onClick={() => {
                      onOpenFile(path)
                    }}
                  >
                    {path}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.list}>
          <h3 className={styles.listTitle}>{t.agentsEvents}</h3>
          {info.events.length === 0 && <p className={styles.muted}>{t.agentsNoEvents}</p>}
          <ol>
            {[...info.events]
              .reverse()
              .slice(0, EVENTS_SHOWN)
              .map((event, index) => (
                <li key={`${String(event.at)}-${String(index)}`} className={styles.event}>
                  <span className={styles.muted}>{clock(event.at)}</span>
                  <span className={styles.eventText}>{event.text}</span>
                </li>
              ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

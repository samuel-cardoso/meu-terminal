import { useEffect, useId, useRef, useState } from 'react'
import { formatAgo } from '@renderer/agents/format'
import { useMessages } from '@renderer/i18n/use-messages'
import { chipTool, percentText, resetText } from '@renderer/usage/format'
import { useNow } from '@renderer/usage/use-usage'
import {
  USAGE_TOOLS,
  usageLevel,
  windowAt,
  type ToolUsage,
  type UsageLevel,
  type UsageLinkResult,
  type UsageSnapshot,
  type UsageTool,
  type UsageWindow
} from '@shared/usage'
import styles from './UsageChip.module.css'

interface UsageChipProps {
  snapshot: UsageSnapshot
  /** The agent in the tab on screen, whose numbers the chip shows first. */
  prefer: UsageTool | null
  onLinkClaude: () => Promise<UsageLinkResult>
  onUnlinkClaude: () => Promise<UsageLinkResult>
}

const LEVELS: readonly UsageLevel[] = ['ok', 'warn', 'high']

/** A small mark of the agent's own, in its color, before its model's name. */
const TOOL_MARK: Record<UsageTool, string> = { claude: 'C', codex: 'X' }

/** The worse of a tool's windows, which colors the dot. */
function worstLevel(windows: readonly (UsageWindow | null)[]): UsageLevel | null {
  const levels = windows.filter((window) => window !== null).map((w) => usageLevel(w.usedPercent))
  if (levels.length === 0) return null
  return LEVELS[Math.max(...levels.map((level) => LEVELS.indexOf(level)))] ?? null
}

function Meter({ label, window, now }: { label: string; window: UsageWindow; now: number }) {
  const t = useMessages()
  const level = usageLevel(window.usedPercent)
  const percent = percentText(window.usedPercent)
  return (
    <div className={styles.window}>
      <div className={styles.windowHead}>
        <span>{label}</span>
        <span className={styles.percent} data-level={level}>
          {percent}
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.round(window.usedPercent))}
        aria-valuetext={t.usageUsed(percent)}
        className={styles.track}
      >
        <div
          className={styles.fill}
          data-level={level}
          style={{ width: `${String(Math.min(100, window.usedPercent))}%` }}
        />
      </div>
      {window.resetsAt !== null && (
        <p className={styles.reset}>{resetText(window.resetsAt, now, t)}</p>
      )}
    </div>
  )
}

function ToolSection({
  tool,
  usage,
  linked,
  now,
  busy,
  failed,
  onLink,
  onUnlink
}: {
  tool: UsageTool
  usage: ToolUsage | undefined
  linked: boolean
  now: number
  busy: boolean
  failed: boolean
  onLink: () => void
  onUnlink: () => void
}) {
  const t = useMessages()
  const headingId = useId()
  const session = windowAt(usage?.session ?? null, now)
  const week = windowAt(usage?.week ?? null, now)
  const hasLimits = session !== null || week !== null
  const claudeNote =
    tool !== 'claude' || hasLimits
      ? null
      : !linked
        ? t.usageClaudeSetup
        : usage
          ? t.usageClaudeNoLimits
          : t.usageClaudeWaiting

  return (
    <section className={styles.tool} aria-labelledby={headingId}>
      <div className={styles.toolHead}>
        <h3 id={headingId}>{t.usageToolName[tool]}</h3>
        {usage?.model && <span className={styles.model}>{usage.model}</span>}
      </div>
      {session && <Meter label={t.usageSession} window={session} now={now} />}
      {week && <Meter label={t.usageWeek} window={week} now={now} />}
      {tool === 'codex' && !usage && <p className={styles.note}>{t.usageCodexNone}</p>}
      {claudeNote && <p className={styles.note}>{claudeNote}</p>}
      {usage?.updatedAt !== undefined && usage.updatedAt !== null && hasLimits && (
        <p className={styles.updated}>{t.usageUpdated(formatAgo(now - usage.updatedAt, t))}</p>
      )}
      {tool === 'claude' && (
        <div className={styles.actions}>
          {/* One button whose words change, so focus stays on it after a press. */}
          <button
            type="button"
            className={linked ? styles.quiet : styles.primary}
            disabled={busy}
            onClick={linked ? onUnlink : onLink}
          >
            {linked ? t.usageUndo : t.usageSetUp}
          </button>
        </div>
      )}
      {tool === 'claude' && failed && (
        <p role="alert" className={styles.failed}>
          {t.usageLinkFailed}
        </p>
      )}
    </section>
  )
}

/**
 * The model and plan limits in the status bar, green, orange or red, with
 * a panel that says when each limit starts over.
 */
export function UsageChip({ snapshot, prefer, onLinkClaude, onUnlinkClaude }: UsageChipProps) {
  const t = useMessages()
  const now = useNow(30_000)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const panelId = useId()
  const headingId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const shown = chipTool(snapshot, prefer)
  const session = windowAt(shown?.session ?? null, now)
  const week = windowAt(shown?.week ?? null, now)
  const level = worstLevel([session, week])
  const name = shown ? (shown.model ?? t.usageToolName[shown.tool]) : t.usageChipEmpty

  const spoken = shown
    ? [
        `${t.usageToolName[shown.tool]}${shown.model ? `, ${shown.model}` : ''}`,
        session && `${t.usageSession} ${t.usageUsed(percentText(session.usedPercent))}`,
        week && `${t.usageWeek} ${t.usageUsed(percentText(week.usedPercent))}`
      ]
        .filter(Boolean)
        .join(', ')
    : t.usageLabel

  useEffect(() => {
    if (!open) return
    panelRef.current?.focus()
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    // Escape closes it even when focus has left the panel.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      if (rootRef.current?.contains(document.activeElement)) buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const close = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  const run = (action: () => Promise<UsageLinkResult>) => {
    setBusy(true)
    setFailed(false)
    void action()
      .then((result) => {
        setFailed(result === 'failed')
      })
      .catch(() => {
        setFailed(true)
      })
      .finally(() => {
        setBusy(false)
      })
  }

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.chip}
        aria-label={`${spoken}. ${t.usageShow}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setOpen((value) => !value)
        }}
      >
        {shown ? (
          <span aria-hidden="true" className={styles.mark} data-tool={shown.tool}>
            {TOOL_MARK[shown.tool]}
          </span>
        ) : (
          <span aria-hidden="true" className={styles.dot} data-level={level ?? 'none'} />
        )}
        <span aria-hidden="true" className={styles.name}>
          {name}
        </span>
        {session && (
          <span aria-hidden="true" data-level={usageLevel(session.usedPercent)}>
            {t.usageSessionShort} {percentText(session.usedPercent)}
          </span>
        )}
        {week && (
          <span aria-hidden="true" data-level={usageLevel(week.usedPercent)}>
            {t.usageWeekShort} {percentText(week.usedPercent)}
          </span>
        )}
      </button>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={headingId}
          tabIndex={-1}
          className={styles.panel}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              close()
            }
          }}
        >
          <div className={styles.panelHead}>
            <h2 id={headingId}>{t.usageLabel}</h2>
            <button
              type="button"
              className={styles.close}
              aria-label={t.usageClose}
              onClick={close}
            >
              ×
            </button>
          </div>
          {USAGE_TOOLS.map((tool) => (
            <ToolSection
              key={tool}
              tool={tool}
              usage={snapshot.tools.find((entry) => entry.tool === tool)}
              linked={snapshot.claudeLinked}
              now={now}
              busy={busy}
              failed={failed}
              onLink={() => {
                run(onLinkClaude)
              }}
              onUnlink={() => {
                run(onUnlinkClaude)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

import type { Messages } from '@renderer/i18n/messages'
import type { ToolUsage, UsageSnapshot, UsageTool } from '@shared/usage'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "45 min", "2 h 10 min", "3 d 4 h"; under a minute reads "1 min". */
export function formatSpan(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE))
  if (minutes < 60) return `${String(minutes)} min`
  if (ms < DAY) {
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`
  }
  const days = Math.floor(ms / DAY)
  const hours = Math.floor((ms % DAY) / HOUR)
  return hours === 0 ? `${String(days)} d` : `${String(days)} d ${String(hours)} h`
}

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
const dayAndClock = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit'
})

const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate()

/** When a window starts again: "Resets at 14:30 · in 2 h 10 min", with the day when it isn't today. */
export function resetText(resetsAt: number, now: number, t: Messages): string {
  const when = new Date(resetsAt)
  const span = formatSpan(resetsAt - now)
  return sameDay(when, new Date(now))
    ? t.usageResetsAt(clock.format(when), span)
    : t.usageResetsOn(dayAndClock.format(when), span)
}

/**
 * The tool the status bar shows: the agent in the tab on screen when it has
 * numbers, otherwise whichever tool wrote last.
 */
export function chipTool(snapshot: UsageSnapshot, prefer: UsageTool | null): ToolUsage | null {
  const preferred = snapshot.tools.find((tool) => tool.tool === prefer)
  if (preferred) return preferred
  return snapshot.tools.reduce<ToolUsage | null>(
    (best, tool) => (best === null || (tool.updatedAt ?? 0) > (best.updatedAt ?? 0) ? tool : best),
    null
  )
}

/** A share as a whole number: 23.6 reads "24%". */
export const percentText = (percent: number): string => `${String(Math.round(percent))}%`

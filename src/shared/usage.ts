/**
 * How much of their plan's limits Claude Code and Codex have used, read
 * from what those tools already write, without running /usage.
 */
export type UsageTool = 'claude' | 'codex'

export const USAGE_TOOLS: readonly UsageTool[] = ['claude', 'codex']

export interface UsageWindow {
  /** 0 to 100 (a little over 100 once the limit is hit). */
  usedPercent: number
  /** When the window starts again, in ms since the epoch; null when unknown. */
  resetsAt: number | null
}

export interface ToolUsage {
  tool: UsageTool
  /** The model of the latest session, as the tool names it. */
  model: string | null
  /** The rolling 5-hour window. */
  session: UsageWindow | null
  /** The 7-day window. */
  week: UsageWindow | null
  /** When the tool last wrote these numbers, in ms since the epoch. */
  updatedAt: number | null
}

export interface UsageSnapshot {
  tools: ToolUsage[]
  /**
   * Whether Claude Code passes its limits to the app. Claude Code only
   * gives them to a status line command, which the user sets up once.
   */
  claudeLinked: boolean
}

export const EMPTY_USAGE: Readonly<UsageSnapshot> = Object.freeze({
  tools: [],
  claudeLinked: false
})

export type UsageLevel = 'ok' | 'warn' | 'high'

/** Green below 70 %, orange from 70 %, red from 90 %. */
export function usageLevel(percent: number): UsageLevel {
  if (percent >= 90) return 'high'
  if (percent >= 70) return 'warn'
  return 'ok'
}

/**
 * A window as it stands at `now`: once its reset time has passed, nothing
 * of it is used any more, as the tools themselves count it.
 */
export function windowAt(window: UsageWindow | null, now: number): UsageWindow | null {
  if (!window) return null
  if (window.resetsAt !== null && window.resetsAt <= now) return { usedPercent: 0, resetsAt: null }
  return window
}

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

/** Reads a window, given its used share and reset time in epoch seconds. */
export function readWindow(used: unknown, resetsAtSeconds: unknown): UsageWindow | null {
  const percent = finite(used)
  if (percent === null || percent < 0) return null
  const resets = finite(resetsAtSeconds)
  return {
    usedPercent: Math.min(percent, 1000),
    resetsAt: resets !== null && resets > 0 ? resets * 1000 : null
  }
}

/** What came of asking to set up, or undo, the Claude Code status line bridge. */
export type UsageLinkResult = 'linked' | 'unlinked' | 'cancelled' | 'invalid-settings' | 'failed'

import { join } from 'node:path'
import { readWindow, type ToolUsage, type UsageWindow } from '@shared/usage'
import { filesByAge, foldersDescending, objectAt, parseJsonObject, tailLines, textAt } from './tail'

/** Where Codex keeps its session logs: $CODEX_HOME/sessions/YYYY/MM/DD/rollout-*.jsonl. */
export const codexSessionsDir = (home: string, env: NodeJS.ProcessEnv): string =>
  join(env.CODEX_HOME ?? join(home, '.codex'), 'sessions')

/** How many of the newest session logs are looked at before giving up. */
const FILES_TO_TRY = 6

/** Windows up to this long count as the 5-hour session, longer ones as the week. */
const SESSION_WINDOW_MAX_MINUTES = 6 * 60

export interface CodexReading {
  model: string | null
  session: UsageWindow | null
  week: UsageWindow | null
  /** When Codex wrote the limits, in ms; null when the line has no time. */
  at: number | null
  found: boolean
}

function lineTime(line: Record<string, unknown>): number | null {
  const text = textAt(line.timestamp)
  if (!text) return null
  const time = Date.parse(text)
  return Number.isNaN(time) ? null : time
}

/**
 * One limit window as Codex writes it. Recent versions give `resets_at` in
 * epoch seconds; older ones give `resets_in_seconds` from the line's time.
 */
function codexWindow(value: unknown, at: number | null): UsageWindow | null {
  const raw = objectAt(value)
  if (!raw) return null
  if (raw.resets_at === undefined && typeof raw.resets_in_seconds === 'number' && at !== null) {
    return readWindow(raw.used_percent, at / 1000 + raw.resets_in_seconds)
  }
  return readWindow(raw.used_percent, raw.resets_at)
}

/**
 * Reads the newest limits and model from the end of a Codex session log,
 * given its lines newest first.
 */
export function readCodexLines(lines: readonly string[]): CodexReading {
  const reading: CodexReading = { model: null, session: null, week: null, at: null, found: false }
  for (const text of lines) {
    if (reading.found && reading.model !== null) break
    if (!text.includes('rate_limits') && !text.includes('turn_context')) continue
    const line = parseJsonObject(text)
    const payload = objectAt(line?.payload)
    if (!line || !payload) continue
    if (line.type === 'turn_context' && reading.model === null) {
      reading.model = textAt(payload.model)
      continue
    }
    if (reading.found || line.type !== 'event_msg' || payload.type !== 'token_count') continue
    const limits = objectAt(payload.rate_limits)
    if (!limits) continue
    const at = lineTime(line)
    const windows = [limits.primary, limits.secondary].map((value) => ({
      window: codexWindow(value, at),
      minutes: objectAt(value)?.window_minutes
    }))
    for (const [index, { window, minutes }] of windows.entries()) {
      if (!window) continue
      const isSession =
        typeof minutes === 'number' ? minutes <= SESSION_WINDOW_MAX_MINUTES : index === 0
      if (isSession) reading.session ??= window
      else reading.week ??= window
    }
    reading.at = at
    reading.found = reading.session !== null || reading.week !== null
  }
  return reading
}

/** The newest session logs, newest first, walking the date folders back. */
async function newestLogs(dir: string): Promise<{ path: string; mtime: number }[]> {
  const found: { path: string; mtime: number }[] = []
  for (const year of await foldersDescending(dir)) {
    for (const month of await foldersDescending(join(dir, year))) {
      for (const day of await foldersDescending(join(dir, year, month))) {
        const files = await filesByAge(join(dir, year, month, day), (name) =>
          name.endsWith('.jsonl')
        )
        found.push(...files)
        if (found.length >= FILES_TO_TRY) return found.slice(0, FILES_TO_TRY)
      }
    }
  }
  return found
}

/**
 * Codex's model and plan limits as of its latest reply, read from its own
 * session logs. Null when Codex hasn't written any limits yet.
 */
export async function readCodexUsage(
  home: string,
  env: NodeJS.ProcessEnv
): Promise<ToolUsage | null> {
  const logs = await newestLogs(codexSessionsDir(home, env))
  let model: string | null = null
  for (const log of logs) {
    const reading = readCodexLines(await tailLines(log.path))
    model ??= reading.model
    if (!reading.found) continue
    return {
      tool: 'codex',
      model: model ?? reading.model,
      session: reading.session,
      week: reading.week,
      updatedAt: reading.at ?? log.mtime
    }
  }
  return null
}

import type { Messages } from '@renderer/i18n/messages'

/** "12 s ago", "3 min ago", "now". */
export function formatAgo(ms: number, t: Messages): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 5) return t.agentsNow
  if (seconds < 60) return t.agentsAgo(`${String(seconds)} s`)
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return t.agentsAgo(`${String(minutes)} min`)
  return t.agentsAgo(`${String(Math.floor(minutes / 60))} h`)
}

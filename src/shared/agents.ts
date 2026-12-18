/**
 * AI coding agents (Claude Code, Codex) running inside the app's terminals.
 * The main process finds them and reads what they do; the page shows them
 * in the Agents view.
 */

export const AGENT_KINDS = ['claude', 'codex'] as const
export type AgentKind = (typeof AGENT_KINDS)[number]

/** working: busy; waiting: asks you something; idle: done, waiting for a new task. */
export type AgentStatus = 'working' | 'waiting' | 'idle'

export interface AgentEvent {
  /** Milliseconds since the epoch. */
  at: number
  /** What it did, in a few words, such as "Edit src/app.ts". */
  text: string
}

export interface AgentInfo {
  /** The terminal it runs in. */
  ptyId: string
  kind: AgentKind
  status: AgentStatus
  /** The first thing it was asked, shortened. */
  task: string | null
  /** What it asks you right now, when waiting. */
  question: string | null
  /** When it started asking, while waiting. */
  waitingSince: number | null
  /** Files it changed, as absolute paths, most recent first. */
  files: string[]
  /** When it was first seen. */
  startedAt: number
  lastActivityAt: number
  /** Its last steps, oldest first, from the last few minutes. */
  events: AgentEvent[]
}

export interface AgentsSnapshot {
  agents: AgentInfo[]
}

export type AgentAnswer = 'yes' | 'no'

export const isAgentAnswer = (value: unknown): value is AgentAnswer =>
  value === 'yes' || value === 'no'

/** How long events stay in an agent's timeline. */
export const AGENT_TIMELINE_MS = 10 * 60 * 1000

export const AGENT_NAMES: Record<AgentKind, string> = {
  claude: 'Claude Code',
  codex: 'Codex'
}

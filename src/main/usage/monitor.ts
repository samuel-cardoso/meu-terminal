import type { ToolUsage, UsageSnapshot } from '@shared/usage'

export interface UsageMonitorDeps {
  readClaude: () => Promise<ToolUsage | null>
  readCodex: () => Promise<ToolUsage | null>
  isClaudeLinked: () => Promise<boolean>
  /** Tells every window about a new snapshot. */
  send: (snapshot: UsageSnapshot) => void
}

/**
 * Reads Claude Code's and Codex's model and plan limits now and then, and
 * tells the windows only when something changed.
 */
export class UsageMonitor {
  readonly #deps: UsageMonitorDeps
  #current: UsageSnapshot = { tools: [], claudeLinked: false }
  #sent = JSON.stringify(this.#current)
  #running: Promise<UsageSnapshot> | null = null

  constructor(deps: UsageMonitorDeps) {
    this.#deps = deps
  }

  get current(): UsageSnapshot {
    return this.#current
  }

  /** Reads again; a read already under way is shared rather than repeated. */
  tick(): Promise<UsageSnapshot> {
    this.#running ??= this.#read().finally(() => {
      this.#running = null
    })
    return this.#running
  }

  async #read(): Promise<UsageSnapshot> {
    const failSafe = <T>(read: () => Promise<T>, fallback: T): Promise<T> =>
      read().catch(() => fallback)
    const [claude, codex, claudeLinked] = await Promise.all([
      failSafe(this.#deps.readClaude, null),
      failSafe(this.#deps.readCodex, null),
      failSafe(this.#deps.isClaudeLinked, false)
    ])
    const tools = [claude, codex].filter((tool) => tool !== null)
    const snapshot: UsageSnapshot = { tools, claudeLinked }
    this.#current = snapshot
    const text = JSON.stringify(snapshot)
    if (text !== this.#sent) {
      this.#sent = text
      this.#deps.send(snapshot)
    }
    return snapshot
  }
}

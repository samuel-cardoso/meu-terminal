import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { readWindow, type ToolUsage } from '@shared/usage'
import { filesByAge, objectAt, parseJsonObject, tailLines, textAt, type Json } from './tail'

/** The file the status line bridge writes Claude Code's latest details to. */
export const CLAUDE_STATUS_FILE = 'claude.json'

/** Claude Code's own folder: $CLAUDE_CONFIG_DIR or ~/.claude. */
export const claudeConfigDir = (home: string, env: NodeJS.ProcessEnv): string =>
  env.CLAUDE_CONFIG_DIR ?? join(home, '.claude')

/**
 * A short name for a model id: "claude-lyra-3-2-20260101" reads "Lyra 3.2".
 * Ids that don't look like Claude's come back as they are.
 */
export function friendlyModel(id: string): string {
  if (!id.startsWith('claude-')) return id
  const parts = id
    .slice('claude-'.length)
    .replace(/-\d{8}$/, '')
    .replace(/\[.*\]$/, '')
    .split('-')
    .filter((part) => part !== '')
  const words = parts.filter((part) => !/^\d+$/.test(part))
  const numbers = parts.filter((part) => /^\d+$/.test(part))
  if (words.length === 0) return id
  const name = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
  return numbers.length > 0 ? `${name} ${numbers.join('.')}` : name
}

/**
 * What Claude Code passes to a status line command: its model and, for
 * Pro and Max plans, the 5-hour and 7-day limits.
 */
export function readClaudeStatus(input: Json, writtenAt: number): ToolUsage {
  const model = objectAt(input.model)
  const limits = objectAt(input.rate_limits)
  const window = (value: unknown) => {
    const raw = objectAt(value)
    return raw ? readWindow(raw.used_percentage, raw.resets_at) : null
  }
  const id = textAt(model?.id)
  return {
    tool: 'claude',
    model: textAt(model?.display_name) ?? (id ? friendlyModel(id) : null),
    session: window(limits?.five_hour),
    week: window(limits?.seven_day),
    updatedAt: writtenAt
  }
}

/** The model of the newest assistant reply in a transcript's lines, newest first. */
export function modelFromTranscript(lines: readonly string[]): string | null {
  for (const text of lines) {
    if (!text.includes('"assistant"')) continue
    const line = parseJsonObject(text)
    if (line?.type !== 'assistant') continue
    const id = textAt(objectAt(line.message)?.model)
    // Claude Code writes "<synthetic>" for replies it makes up itself.
    if (id && !id.startsWith('<')) return friendlyModel(id)
  }
  return null
}

/** How often the transcript folders are searched again for a newer session. */
const TRANSCRIPT_RESCAN_MS = 60_000

/**
 * Claude Code's model and limits. The limits come only through the status
 * line bridge; without it the model still comes from the newest transcript.
 */
export class ClaudeUsageReader {
  readonly #statusDir: string
  readonly #projectsDir: string
  readonly #now: () => number
  #transcript: { path: string; scannedAt: number } | null = null

  constructor(options: { statusDir: string; configDir: string; now?: () => number }) {
    this.#statusDir = options.statusDir
    this.#projectsDir = join(options.configDir, 'projects')
    this.#now = options.now ?? Date.now
  }

  async read(): Promise<ToolUsage | null> {
    const fromBridge = await this.#fromBridge()
    if (fromBridge) return fromBridge
    const transcript = await this.#newestTranscript()
    if (!transcript) return null
    const model = modelFromTranscript(await tailLines(transcript.path, 256 * 1024))
    if (!model) return null
    return { tool: 'claude', model, session: null, week: null, updatedAt: transcript.mtime }
  }

  async #fromBridge(): Promise<ToolUsage | null> {
    const path = join(this.#statusDir, CLAUDE_STATUS_FILE)
    try {
      const [text, info] = await Promise.all([readFile(path, 'utf8'), stat(path)])
      const input = parseJsonObject(text)
      return input ? readClaudeStatus(input, info.mtimeMs) : null
    } catch {
      return null
    }
  }

  async #newestTranscript(): Promise<{ path: string; mtime: number } | null> {
    const now = this.#now()
    const cached = this.#transcript
    if (cached && now - cached.scannedAt < TRANSCRIPT_RESCAN_MS) {
      try {
        return { path: cached.path, mtime: (await stat(cached.path)).mtimeMs }
      } catch {
        this.#transcript = null
      }
    }
    let projects: string[]
    try {
      projects = await readdir(this.#projectsDir)
    } catch {
      return null
    }
    let newest: { path: string; mtime: number } | null = null
    for (const project of projects) {
      const [file] = await filesByAge(join(this.#projectsDir, project), (name) =>
        name.endsWith('.jsonl')
      )
      if (file && (!newest || file.mtime > newest.mtime)) newest = file
    }
    this.#transcript = newest ? { path: newest.path, scannedAt: now } : null
    return newest
  }
}

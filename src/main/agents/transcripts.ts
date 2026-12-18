import { open, readdir, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import type { AgentEvent, AgentKind } from '@shared/agents'

/**
 * What an agent's own session log says: what it was asked, what it did and
 * which files it changed. Claude Code and Codex each write one JSON object
 * per line; both formats are read here, line by line, as they grow.
 */
export interface TranscriptDigest {
  task: string | null
  /** Absolute paths, most recent first. */
  files: string[]
  events: AgentEvent[]
}

export const emptyDigest = (): TranscriptDigest => ({ task: null, files: [], events: [] })

const MAX_EVENTS = 200
const MAX_FILES = 200
const TASK_LENGTH = 140

type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const str = (value: unknown): string | null => (typeof value === 'string' ? value : null)

const oneLine = (text: string, max: number): string => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/** A path as short as it can be, relative to the agent's folder when inside it. */
const shortPath = (path: string, cwd: string): string => {
  if (!isAbsolute(path)) return path
  const inside = relative(cwd, path)
  return inside && !inside.startsWith('..') && !isAbsolute(inside)
    ? inside.split(sep).join('/')
    : path
}

const absolutePath = (path: string, cwd: string): string =>
  isAbsolute(path) ? path : join(cwd, path)

function addEvent(digest: TranscriptDigest, at: number, text: string): void {
  digest.events.push({ at, text })
  if (digest.events.length > MAX_EVENTS) digest.events.splice(0, digest.events.length - MAX_EVENTS)
}

function addFile(digest: TranscriptDigest, path: string): void {
  const index = digest.files.indexOf(path)
  if (index >= 0) digest.files.splice(index, 1)
  digest.files.unshift(path)
  if (digest.files.length > MAX_FILES) digest.files.length = MAX_FILES
}

/** Text a person typed: not a tool result, not a wrapper the agent adds itself. */
function personText(content: unknown): string | null {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return null
  const texts: string[] = []
  for (const part of content) {
    if (!isRecord(part)) continue
    if (part.type === 'tool_result') return null
    const text = str(part.text)
    if ((part.type === 'text' || part.type === 'input_text') && text) texts.push(text)
  }
  return texts.length > 0 ? texts.join(' ') : null
}

const isWrapper = (text: string): boolean => /^\s*</.test(text) || text.trim().length === 0

const timeOf = (value: unknown, fallback: number): number => {
  const parsed = typeof value === 'string' ? Date.parse(value) : Number.NaN
  return Number.isFinite(parsed) ? parsed : fallback
}

const CLAUDE_EDITS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

function claudeToolEvent(name: string, input: Json, cwd: string): string {
  const file = str(input.file_path) ?? str(input.notebook_path)
  if (file) return `${name} ${shortPath(file, cwd)}`
  const command = str(input.command)
  if (command) return `${name}: ${oneLine(command, 80)}`
  const pattern = str(input.pattern) ?? str(input.query) ?? str(input.url) ?? str(input.description)
  return pattern ? `${name} ${oneLine(pattern, 80)}` : name
}

/** Reads one line of a Claude Code session log (~/.claude/projects/…/<id>.jsonl). */
export function applyClaudeLine(
  digest: TranscriptDigest,
  line: string,
  cwd: string,
  now: number
): void {
  const entry = parse(line)
  if (!entry) return
  const at = timeOf(entry.timestamp, now)
  const message = isRecord(entry.message) ? entry.message : null
  if (!message) return
  if (entry.type === 'user' && entry.isMeta !== true) {
    const text = personText(message.content)
    if (text && !isWrapper(text)) {
      digest.task ??= oneLine(text, TASK_LENGTH)
      addEvent(digest, at, `You: ${oneLine(text, 80)}`)
    }
    return
  }
  if (entry.type !== 'assistant' || !Array.isArray(message.content)) return
  for (const part of message.content) {
    if (!isRecord(part) || part.type !== 'tool_use') continue
    const name = str(part.name) ?? 'Tool'
    const input = isRecord(part.input) ? part.input : {}
    addEvent(digest, at, claudeToolEvent(name, input, cwd))
    const file = str(input.file_path) ?? str(input.notebook_path)
    if (CLAUDE_EDITS.has(name) && file) addFile(digest, absolutePath(file, cwd))
  }
}

/** Paths an apply_patch body touches. */
export function patchFiles(patch: string): string[] {
  const files: string[] = []
  for (const match of patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) {
    const path = match[1]?.trim()
    if (path) files.push(path)
  }
  for (const match of patch.matchAll(/^\*\*\* Move to: (.+)$/gm)) {
    const path = match[1]?.trim()
    if (path) files.push(path)
  }
  return files
}

function codexCommand(argumentsJson: unknown): string[] | null {
  const parsed = typeof argumentsJson === 'string' ? parse(argumentsJson) : null
  const command = parsed?.command
  if (Array.isArray(command))
    return command.filter((part): part is string => typeof part === 'string')
  return typeof command === 'string' ? [command] : null
}

/** Reads one line of a Codex session log (~/.codex/sessions/YYYY/MM/DD/rollout-….jsonl). */
export function applyCodexLine(
  digest: TranscriptDigest,
  line: string,
  cwd: string,
  now: number
): void {
  const entry = parse(line)
  if (entry?.type !== 'response_item' || !isRecord(entry.payload)) return
  const at = timeOf(entry.timestamp, now)
  const item = entry.payload
  if (item.type === 'message' && item.role === 'user') {
    const text = personText(item.content)
    if (text && !isWrapper(text)) {
      digest.task ??= oneLine(text, TASK_LENGTH)
      addEvent(digest, at, `You: ${oneLine(text, 80)}`)
    }
    return
  }
  const patch =
    item.type === 'custom_tool_call' && item.name === 'apply_patch' ? str(item.input) : null
  const command = item.type === 'function_call' ? codexCommand(item.arguments) : null
  const patchText = patch ?? command?.find((part) => part.includes('*** Begin Patch')) ?? null
  if (patchText) {
    const files = patchFiles(patchText)
    for (const file of files) addFile(digest, absolutePath(file, cwd))
    addEvent(digest, at, files.length > 0 ? `Edit ${files.join(', ')}` : 'Edit')
    return
  }
  if (command) {
    // Codex wraps commands as ["bash", "-lc", "<command>"].
    const shown =
      command.length >= 3 && (command[0] ?? '').endsWith('sh') ? command.slice(2) : command
    addEvent(digest, at, `Run: ${oneLine(shown.join(' '), 80)}`)
  } else if (item.type === 'function_call' || item.type === 'custom_tool_call') {
    addEvent(digest, at, str(item.name) ?? 'Tool')
  }
}

function parse(line: string): Json | null {
  try {
    const value: unknown = JSON.parse(line)
    return isRecord(value) ? value : null
  } catch {
    return null
  }
}

const READ_LIMIT = 4 * 1024 * 1024

/** Follows one log file, reading only what was added since the last read. */
export class TranscriptFollower {
  readonly file: string
  readonly digest = emptyDigest()
  #offset = 0
  #partial = ''
  readonly #apply: typeof applyClaudeLine

  constructor(
    file: string,
    kind: AgentKind,
    readonly cwd: string
  ) {
    this.file = file
    this.#apply = kind === 'claude' ? applyClaudeLine : applyCodexLine
  }

  async read(now: number): Promise<void> {
    let handle
    try {
      handle = await open(this.file, 'r')
      const { size } = await handle.stat()
      if (size < this.#offset) {
        // Rewritten from scratch: start over.
        this.#offset = 0
        this.#partial = ''
      }
      while (this.#offset < size) {
        const length = Math.min(READ_LIMIT, size - this.#offset)
        const buffer = Buffer.alloc(length)
        const { bytesRead } = await handle.read(buffer, 0, length, this.#offset)
        if (bytesRead === 0) break
        this.#offset += bytesRead
        const lines = (this.#partial + buffer.subarray(0, bytesRead).toString('utf8')).split('\n')
        this.#partial = lines.pop() ?? ''
        for (const line of lines) if (line.trim()) this.#apply(this.digest, line, this.cwd, now)
      }
    } catch {
      // Gone or unreadable: keep what was read.
    } finally {
      await handle?.close()
    }
  }
}

/** Where Claude Code keeps the logs of sessions started in `cwd`. */
export const claudeProjectDir = (home: string, cwd: string): string =>
  join(home, '.claude', 'projects', cwd.replace(/[^A-Za-z0-9]/g, '-'))

async function newestFiles(dir: string, since: number): Promise<{ path: string; mtime: number }[]> {
  try {
    const names = (await readdir(dir)).filter((name) => name.endsWith('.jsonl'))
    const found = await Promise.all(
      names.map(async (name) => {
        const path = join(dir, name)
        try {
          return { path, mtime: (await stat(path)).mtimeMs }
        } catch {
          return null
        }
      })
    )
    return found
      .filter(
        (entry): entry is { path: string; mtime: number } => entry !== null && entry.mtime >= since
      )
      .sort((a, b) => b.mtime - a.mtime)
  } catch {
    return []
  }
}

async function firstLine(path: string): Promise<string> {
  let handle
  try {
    handle = await open(path, 'r')
    const buffer = Buffer.alloc(64 * 1024)
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
    return buffer.subarray(0, bytesRead).toString('utf8').split('\n')[0] ?? ''
  } catch {
    return ''
  } finally {
    await handle?.close()
  }
}

const pad = (value: number): string => String(value).padStart(2, '0')

/**
 * The log of the session an agent is running in `cwd`: the newest one
 * written to since the agent started.
 */
export async function findTranscript(
  kind: AgentKind,
  home: string,
  cwd: string,
  since: number
): Promise<string | null> {
  // Give a little room for clocks and for the log being created first.
  const from = since - 5000
  if (kind === 'claude')
    return (await newestFiles(claudeProjectDir(home, cwd), from))[0]?.path ?? null
  const days = [0, 1].map((back) => {
    const day = new Date(Date.now() - back * 24 * 60 * 60 * 1000)
    return join(
      home,
      '.codex',
      'sessions',
      String(day.getFullYear()),
      pad(day.getMonth() + 1),
      pad(day.getDate())
    )
  })
  for (const dir of days) {
    for (const { path } of await newestFiles(dir, from)) {
      const meta = parse(await firstLine(path))
      const payload = meta && isRecord(meta.payload) ? meta.payload : null
      if (payload && str(payload.cwd) === cwd) return path
    }
  }
  return null
}

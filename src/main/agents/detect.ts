import { AGENT_KINDS, type AgentKind } from '@shared/agents'

export interface ProcessEntry {
  pid: number
  ppid: number
  /** The full command line. */
  args: string
}

/** Reads `ps -A -o pid=,ppid=,args=` output. */
export function parseProcessList(text: string): ProcessEntry[] {
  const entries: ProcessEntry[] = []
  for (const line of text.split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line)
    if (!match) continue
    entries.push({ pid: Number(match[1]), ppid: Number(match[2]), args: (match[3] ?? '').trim() })
  }
  return entries
}

const PATTERNS: Record<AgentKind, RegExp> = {
  // The `claude` command, or Node running the package's entry point.
  claude: /(?:^|[\s/])claude(?:\s|$)|@anthropic-ai\/claude-code\//,
  codex: /(?:^|[\s/])codex(?:\s|$)|@openai\/codex\//
}

/** Which agent a command line runs, if any. */
export function agentKindOf(args: string): AgentKind | null {
  // Only the program and its first argument count: `grep claude` is no agent.
  const [program = '', first = ''] = args.split(/\s+/)
  const head = /(?:^|\/)(?:node|bun|deno)$/.test(program) ? `${program} ${first}` : program
  return AGENT_KINDS.find((kind) => PATTERNS[kind].test(head)) ?? null
}

/** The first agent among a shell's descendants, closest to the shell first. */
export function findAgent(
  shellPid: number,
  processes: readonly ProcessEntry[]
): { pid: number; kind: AgentKind } | null {
  const children = new Map<number, ProcessEntry[]>()
  for (const entry of processes) {
    const list = children.get(entry.ppid) ?? []
    list.push(entry)
    children.set(entry.ppid, list)
  }
  const queue = [...(children.get(shellPid) ?? [])]
  const seen = new Set<number>([shellPid])
  while (queue.length > 0) {
    const next = queue.shift()
    if (!next || seen.has(next.pid)) continue
    seen.add(next.pid)
    const kind = agentKindOf(next.args)
    if (kind) return { pid: next.pid, kind }
    queue.push(...(children.get(next.pid) ?? []))
  }
  return null
}

// CSI, OSC and other escape sequences, as terminals send them.
const ESCAPES =
  // eslint-disable-next-line no-control-regex
  /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-Z\\-_]|[\x00-\x08\x0b-\x1f\x7f]/g

/** Terminal output as plain text: escape codes become spaces, lines stay. */
export function plainText(data: string): string {
  return data.replace(/\r\n?/g, '\n').replace(ESCAPES, ' ')
}

// What Claude Code and Codex show when they need a yes before going on.
const QUESTION = /\b(?:Do you want to|Would you like to|Allow)\b[^?\n]{1,160}\?/g

/**
 * The approval question in a piece of terminal output, if there is one,
 * with the line above it for context (often the command or the file).
 */
export function findQuestion(text: string): string | null {
  const plain = plainText(text)
  let last: RegExpExecArray | null = null
  for (const match of plain.matchAll(QUESTION)) last = match
  if (!last) return null
  const question = squeeze(last[0])
  const before = plain
    .slice(0, last.index)
    .split('\n')
    .map(squeeze)
    .filter((line) => line.length > 0 && !/^[─━═\-_|│┃╭╮╰╯ ]+$/.test(line))
  const context = before.at(-1)
  const text2 = context && context.length <= 160 ? `${context} · ${question}` : question
  return text2.slice(0, 300)
}

const squeeze = (line: string): string =>
  line
    .replace(/[│┃╭╮╰╯]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

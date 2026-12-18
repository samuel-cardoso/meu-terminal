import { execFile } from 'node:child_process'
import { readlink } from 'node:fs/promises'
import {
  AGENT_TIMELINE_MS,
  type AgentAnswer,
  type AgentInfo,
  type AgentKind,
  type AgentsSnapshot
} from '@shared/agents'
import type { ShellInfo } from '../pty-manager'
import { findAgent, parseProcessList, type ProcessEntry } from './detect'
import { spellUnder } from './paths'
import { emptyDigest, TranscriptFollower } from './transcripts'

/** Keys that answer an approval question, per agent. */
export const ANSWER_KEYS: Record<AgentKind, Record<AgentAnswer, string>> = {
  // Enter takes the highlighted first choice, "Yes"; Esc says no.
  claude: { yes: '\r', no: '\x1b' },
  codex: { yes: 'y', no: '\x1b' }
}

/** Output within this long means the agent is busy. */
const BUSY_MS = 4000

export interface AgentMonitorDeps {
  shells: () => ShellInfo[]
  processes: () => Promise<ProcessEntry[]>
  /** The folder a process runs in, when the system says. */
  processCwd: (pid: number) => Promise<string | null>
  findTranscript: (kind: AgentKind, cwd: string, since: number) => Promise<string | null>
  /** A folder's real path, to match agents' paths to the project's. */
  realPath?: (path: string) => Promise<string | null>
  write: (ownerId: number, ptyId: string, data: string) => void
  send: (ownerId: number, snapshot: AgentsSnapshot) => void
  now?: () => number
}

interface Tracked {
  pid: number
  kind: AgentKind
  ownerId: number
  startedAt: number
  follower: TranscriptFollower | null
  info: AgentInfo | null
  /** When it started asking the question it asks now. */
  waitingSince: number | null
  /** The real path of the folder its shell started in. */
  realRoot: string | null
}

/**
 * Looks into every shell for a running Claude Code or Codex, and tells each
 * window about the agents in its own terminals: their status, task, files
 * and recent steps.
 */
export class AgentMonitor {
  readonly #deps: AgentMonitorDeps
  readonly #tracked = new Map<string, Tracked>()
  readonly #sent = new Map<number, string>()
  #running = false

  constructor(deps: AgentMonitorDeps) {
    this.#deps = deps
  }

  #realPath(path: string): Promise<string | null> {
    return this.#deps.realPath ? this.#deps.realPath(path) : Promise.resolve(path)
  }

  #now(): number {
    return (this.#deps.now ?? Date.now)()
  }

  async tick(): Promise<void> {
    if (this.#running) return
    this.#running = true
    try {
      await this.#tick()
    } finally {
      this.#running = false
    }
  }

  async #tick(): Promise<void> {
    const shells = this.#deps.shells()
    const processes = shells.length > 0 ? await this.#deps.processes() : []
    const now = this.#now()
    const seen = new Set<string>()
    const byOwner = new Map<number, AgentInfo[]>()

    for (const shell of shells) {
      const found = findAgent(shell.pid, processes)
      if (!found) continue
      seen.add(shell.id)
      let tracked = this.#tracked.get(shell.id)
      if (tracked?.pid !== found.pid) {
        tracked = {
          pid: found.pid,
          kind: found.kind,
          ownerId: shell.ownerId,
          startedAt: now,
          follower: null,
          info: null,
          waitingSince: null,
          realRoot: (await this.#realPath(shell.cwd)) ?? shell.cwd
        }
        this.#tracked.set(shell.id, tracked)
      }
      const cwd = (await this.#deps.processCwd(found.pid)) ?? shell.cwd
      const file = await this.#deps.findTranscript(found.kind, cwd, tracked.startedAt)
      if (file && tracked.follower?.file !== file) {
        tracked.follower = new TranscriptFollower(file, found.kind, cwd)
      }
      await tracked.follower?.read(now)
      const digest = tracked.follower?.digest ?? emptyDigest()
      const lastEvent = digest.events.at(-1)?.at ?? 0
      const lastActivityAt = Math.max(shell.lastOutputAt, lastEvent, tracked.startedAt)
      tracked.waitingSince = shell.question ? (tracked.waitingSince ?? now) : null
      const info: AgentInfo = {
        ptyId: shell.id,
        kind: found.kind,
        status: shell.question
          ? 'waiting'
          : now - shell.lastOutputAt < BUSY_MS
            ? 'working'
            : 'idle',
        task: digest.task,
        question: shell.question,
        waitingSince: tracked.waitingSince,
        files: digest.files
          .slice(0, 50)
          .map((path) => spellUnder(path, tracked.realRoot ?? shell.cwd, shell.cwd)),
        startedAt: tracked.startedAt,
        lastActivityAt,
        events: digest.events.filter((event) => now - event.at <= AGENT_TIMELINE_MS).slice(-40)
      }
      tracked.info = info
      const list = byOwner.get(shell.ownerId) ?? []
      list.push(info)
      byOwner.set(shell.ownerId, list)
    }

    for (const id of [...this.#tracked.keys()]) if (!seen.has(id)) this.#tracked.delete(id)

    const owners = new Set([...this.#sent.keys(), ...byOwner.keys()])
    for (const ownerId of owners) {
      const snapshot: AgentsSnapshot = { agents: byOwner.get(ownerId) ?? [] }
      const json = JSON.stringify(snapshot)
      if (this.#sent.get(ownerId) === json) continue
      if (snapshot.agents.length === 0) this.#sent.delete(ownerId)
      else this.#sent.set(ownerId, json)
      this.#deps.send(ownerId, snapshot)
    }
  }

  /** Answers an agent's question, only while it is asking one. */
  answer(ownerId: number, ptyId: string, answer: AgentAnswer): boolean {
    const tracked = this.#tracked.get(ptyId)
    const shell = this.#deps.shells().find((entry) => entry.id === ptyId)
    if (tracked?.ownerId !== ownerId || !shell?.question) return false
    this.#deps.write(ownerId, ptyId, ANSWER_KEYS[tracked.kind][answer])
    return true
  }

  /** Forgets a window's agents, e.g. when it closes. */
  forgetOwner(ownerId: number): void {
    this.#sent.delete(ownerId)
    for (const [id, tracked] of this.#tracked)
      if (tracked.ownerId === ownerId) this.#tracked.delete(id)
  }
}

/** The process table with command lines. */
export function readProcessList(): Promise<ProcessEntry[]> {
  if (process.platform === 'win32') return Promise.resolve([])
  return new Promise((resolve) => {
    execFile(
      'ps',
      ['-A', '-ww', '-o', 'pid=,ppid=,args='],
      { timeout: 2000, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout) => {
        resolve(error ? [] : parseProcessList(stdout))
      }
    )
  })
}

/** A process's working folder: /proc on Linux, lsof on macOS. */
export async function processCwd(pid: number): Promise<string | null> {
  if (process.platform === 'linux') {
    try {
      return await readlink(`/proc/${String(pid)}/cwd`)
    } catch {
      return null
    }
  }
  if (process.platform !== 'darwin') return null
  return new Promise((resolve) => {
    execFile(
      'lsof',
      ['-a', '-d', 'cwd', '-p', String(pid), '-Fn'],
      { timeout: 2000 },
      (error, stdout) => {
        const line = error ? undefined : stdout.split('\n').find((entry) => entry.startsWith('n'))
        resolve(line ? line.slice(1) : null)
      }
    )
  })
}

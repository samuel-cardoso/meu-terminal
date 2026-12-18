import { randomUUID } from 'node:crypto'
import type { PtyCreated, PtyCreateOptions } from '@shared/pty'
import { findQuestion } from './agents/detect'
import { stopProcessTree, terminateProcessTreeSync } from './process-tree'

/** The parts of a node-pty process we use. Lets tests swap in a fake. */
export interface PtyProcess {
  readonly pid: number
  onData(listener: (data: string) => void): { dispose(): void }
  onExit(listener: (event: { exitCode: number; signal?: number }) => void): { dispose(): void }
  write(data: string): void
  resize(cols: number, rows: number): void
  kill(signal?: string): void
}

export interface SpawnRequest {
  file: string
  args: string[]
  cols: number
  rows: number
  cwd: string
  env: Record<string, string>
}

export type SpawnPty = (request: SpawnRequest) => PtyProcess

export interface PtyManagerOptions {
  spawn: SpawnPty
  shell: { file: string; args: string[] }
  env: () => Record<string, string>
  defaultCwd: () => string
  onData: (ownerId: number, id: string, data: string) => void
  onExit: (ownerId: number, id: string, exitCode: number) => void
  /** How long to gather output before sending it, in ms. */
  flushInterval?: number
  /** Stops a process and its children; swapped out in tests. */
  stopTree?: (pid: number) => Promise<void>
  /** Ends a process tree right away, without waiting. */
  terminateTree?: (pid: number) => void
  now?: () => number
}

/** A shell as the agents monitor sees it. */
export interface ShellInfo {
  id: string
  ownerId: number
  pid: number
  cwd: string
  /** When it last printed something. */
  lastOutputAt: number
  /** An approval question printed since the last key typed, if any. */
  question: string | null
}

/** Output kept per shell to spot an agent's approval question. */
const SCAN_LIMIT = 6000

// Focus and mouse reports the terminal sends on its own: not someone typing.
// eslint-disable-next-line no-control-regex
const REPORT = /^(?:\x1b\[[IO]|\x1b\[<[\d;]+[mM]|\x1b\[M[\s\S]{3})+$/

/** A shell to type in, or a shell running one command (a dev server). */
export interface CreateRequest extends PtyCreateOptions {
  command?: string
}

interface Session {
  ownerId: number
  pty: PtyProcess
  /** Commands (dev servers) end with their children; shells get a hangup. */
  runsCommand: boolean
  exited: Promise<void>
  cwd: string
  lastOutputAt: number
  /** Output since the last key typed, for {@link ShellInfo.question}. */
  scan: string
  question: string | null
  buffer: string
  timer: ReturnType<typeof setTimeout> | null
  disposables: { dispose(): void }[]
}

/**
 * Owns every shell process. Output is gathered for a few milliseconds and
 * sent in one message, which keeps IPC traffic low when a command prints a
 * lot. Each session belongs to the window (owner) that created it; other
 * windows can't touch it.
 */
export class PtyManager {
  readonly #sessions = new Map<string, Session>()
  readonly #options: PtyManagerOptions
  readonly #flushInterval: number

  constructor(options: PtyManagerOptions) {
    this.#options = options
    this.#flushInterval = options.flushInterval ?? 5
  }

  get size(): number {
    return this.#sessions.size
  }

  create(ownerId: number, { cols, rows, cwd, command }: CreateRequest): PtyCreated {
    const { shell } = this.#options
    const folder = cwd ?? this.#options.defaultCwd()
    const pty = this.#options.spawn({
      file: shell.file,
      // A login shell runs the command, so it sees the same PATH as a tab.
      args: command === undefined ? shell.args : [...shell.args, '-c', command],
      cols,
      rows,
      cwd: folder,
      env: this.#options.env()
    })
    const id = randomUUID()
    let markExited = (): void => undefined
    const exited = new Promise<void>((resolve) => {
      markExited = resolve
    })
    const session: Session = {
      ownerId,
      pty,
      runsCommand: command !== undefined,
      exited,
      cwd: folder,
      lastOutputAt: this.#now(),
      scan: '',
      question: null,
      buffer: '',
      timer: null,
      disposables: []
    }
    session.disposables.push(
      pty.onData((data) => {
        this.#queue(id, session, data)
      }),
      pty.onExit(({ exitCode }) => {
        this.#flush(id, session)
        this.#dispose(id, session)
        markExited()
        this.#options.onExit(ownerId, id, exitCode)
      })
    )
    this.#sessions.set(id, session)
    return { id, shell: shell.file }
  }

  write(ownerId: number, id: string, data: string): void {
    const session = this.#owned(ownerId, id)
    if (!session) return
    if (!REPORT.test(data)) {
      // Whatever was asked has been answered, or the person moved on.
      session.scan = ''
      session.question = null
    }
    session.pty.write(data)
  }

  /** The shells people type in (not dev servers), for the agents monitor. */
  shells(): ShellInfo[] {
    const list: ShellInfo[] = []
    for (const [id, session] of this.#sessions) {
      if (session.runsCommand) continue
      list.push({
        id,
        ownerId: session.ownerId,
        pid: session.pty.pid,
        cwd: session.cwd,
        lastOutputAt: session.lastOutputAt,
        question: session.question
      })
    }
    return list
  }

  #now(): number {
    return (this.#options.now ?? Date.now)()
  }

  resize(ownerId: number, id: string, cols: number, rows: number): void {
    const session = this.#owned(ownerId, id)
    if (!session) return
    try {
      session.pty.resize(cols, rows)
    } catch {
      // The process may have exited between the check and the call.
    }
  }

  kill(ownerId: number, id: string): void {
    const session = this.#owned(ownerId, id)
    if (session) this.#terminate(id, session)
  }

  /**
   * Stops a session gently (Ctrl-C, then SIGTERM, then SIGKILL) with every
   * process it started, and resolves once they're gone. Its exit event is
   * still sent, so the page sees the session end.
   */
  async stop(ownerId: number, id: string): Promise<void> {
    const session = this.#owned(ownerId, id)
    if (!session) return
    const stopTree = this.#options.stopTree ?? ((pid: number) => stopProcessTree(pid))
    await stopTree(session.pty.pid)
    // The pty may report the exit a moment after the processes are gone.
    await Promise.race([
      session.exited,
      new Promise((resolve) => {
        setTimeout(resolve, 1000)
      })
    ])
    if (this.#sessions.get(id) === session) this.#terminate(id, session)
  }

  /** Ends every shell a window created, e.g. when it reloads or closes. */
  killOwnedBy(ownerId: number): void {
    for (const [id, session] of this.#sessions) {
      if (session.ownerId === ownerId) this.#terminate(id, session)
    }
  }

  /** The shell process behind one of this window's terminals, if it's still there. */
  pidOf(ownerId: number, id: string): number | null {
    return this.#owned(ownerId, id)?.pty.pid ?? null
  }

  killAll(): void {
    for (const [id, session] of this.#sessions) this.#terminate(id, session)
  }

  #owned(ownerId: number, id: string): Session | undefined {
    const session = this.#sessions.get(id)
    return session?.ownerId === ownerId ? session : undefined
  }

  #queue(id: string, session: Session, data: string): void {
    session.lastOutputAt = this.#now()
    session.scan = (session.scan + data).slice(-SCAN_LIMIT)
    session.question = findQuestion(session.scan)
    session.buffer += data
    session.timer ??= setTimeout(() => {
      this.#flush(id, session)
    }, this.#flushInterval)
  }

  #flush(id: string, session: Session): void {
    if (session.timer) clearTimeout(session.timer)
    session.timer = null
    if (!session.buffer) return
    const data = session.buffer
    session.buffer = ''
    this.#options.onData(session.ownerId, id, data)
  }

  #terminate(id: string, session: Session): void {
    this.#dispose(id, session)
    if (session.runsCommand) {
      const terminateTree = this.#options.terminateTree ?? terminateProcessTreeSync
      try {
        terminateTree(session.pty.pid)
      } catch {
        // Already gone.
      }
    }
    try {
      session.pty.kill()
    } catch {
      // Already gone.
    }
  }

  #dispose(id: string, session: Session): void {
    if (session.timer) clearTimeout(session.timer)
    session.timer = null
    for (const disposable of session.disposables) disposable.dispose()
    session.disposables = []
    this.#sessions.delete(id)
  }
}

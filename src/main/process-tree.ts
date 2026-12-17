import { execFile, execFileSync } from 'node:child_process'

/** Reads `ps` output ("pid ppid" per line) into a parent → children map. */
export function parseProcessTable(text: string): Map<number, number[]> {
  const children = new Map<number, number[]>()
  for (const line of text.split('\n')) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number)
    if (!Number.isInteger(pid) || !Number.isInteger(ppid) || pid === undefined) continue
    if (ppid === undefined) continue
    const list = children.get(ppid) ?? []
    list.push(pid)
    children.set(ppid, list)
  }
  return children
}

/** Every process below `pid`, children first then grandchildren. */
export function descendantsOf(pid: number, children: Map<number, number[]>): number[] {
  const result: number[] = []
  const queue = [...(children.get(pid) ?? [])]
  const seen = new Set<number>([pid])
  while (queue.length > 0) {
    const next = queue.shift()
    if (next === undefined || seen.has(next)) continue
    seen.add(next)
    result.push(next)
    queue.push(...(children.get(next) ?? []))
  }
  return result
}

const PS_ARGS = ['-A', '-o', 'pid=,ppid=']

/** The process table, or an empty one where `ps` isn't available. */
export async function readProcessTable(): Promise<Map<number, number[]>> {
  if (process.platform === 'win32') return new Map()
  return new Promise((resolve) => {
    execFile('ps', PS_ARGS, { timeout: 2000 }, (error, stdout) => {
      resolve(error ? new Map() : parseProcessTable(stdout))
    })
  })
}

/** Same as {@link readProcessTable}, for when the app is about to quit. */
export function readProcessTableSync(): Map<number, number[]> {
  if (process.platform === 'win32') return new Map()
  try {
    return parseProcessTable(execFileSync('ps', PS_ARGS, { timeout: 2000, encoding: 'utf8' }))
  } catch {
    return new Map()
  }
}

export interface ProcessControl {
  readTable: () => Promise<Map<number, number[]>>
  /** process.kill: throws when the process is gone. */
  kill: (pid: number, signal: NodeJS.Signals | 0) => void
  wait: (ms: number) => Promise<void>
}

export const systemProcessControl: ProcessControl = {
  readTable: readProcessTable,
  kill: (pid, signal) => process.kill(pid, signal),
  wait: (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms)
    })
}

function signal(control: ProcessControl, pid: number, name: NodeJS.Signals): void {
  try {
    control.kill(pid, name)
  } catch {
    // Already gone, or not ours.
  }
}

function isAlive(control: ProcessControl, pid: number): boolean {
  try {
    control.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM means it exists but belongs to someone else: leave it alone.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Signals a process group (negative pid) and each listed process. */
function signalAll(
  control: ProcessControl,
  root: number,
  pids: readonly number[],
  name: NodeJS.Signals
): void {
  signal(control, -root, name)
  for (const pid of pids) signal(control, pid, name)
}

export interface StopOptions {
  /** How long to wait after Ctrl-C before asking firmly (SIGTERM). */
  interruptMs?: number
  /** How long to wait after SIGTERM before forcing (SIGKILL). */
  terminateMs?: number
}

/**
 * Stops a process and everything it started, the way a person would: Ctrl-C
 * first (dev servers clean up on SIGINT), then SIGTERM, then SIGKILL for
 * whatever is still running. Children that left the process group, such as
 * a watcher started in its own session, are found through the process
 * table, so nothing is left holding a port.
 */
export async function stopProcessTree(
  root: number,
  control: ProcessControl = systemProcessControl,
  { interruptMs = 3000, terminateMs = 2000 }: StopOptions = {}
): Promise<void> {
  const tracked = new Set<number>([root, ...descendantsOf(root, await control.readTable())])
  const living = (): number[] => [...tracked].filter((pid) => isAlive(control, pid))
  const steps: [NodeJS.Signals, number][] = [
    ['SIGINT', interruptMs],
    ['SIGTERM', terminateMs],
    ['SIGKILL', 0]
  ]
  for (const [name, waitMs] of steps) {
    // Pick up anything started since the last look.
    for (const pid of descendantsOf(root, await control.readTable())) tracked.add(pid)
    const pids = living()
    if (pids.length === 0) return
    signalAll(control, root, pids, name)
    const deadline = waitMs
    for (let waited = 0; waited < deadline; waited += 100) {
      await control.wait(100)
      if (living().length === 0) return
    }
  }
}

/**
 * Asks a process tree to end without waiting, for when the app quits:
 * SIGTERM now, SIGKILL shortly after for anything that ignored it.
 */
export function terminateProcessTreeSync(root: number): void {
  const pids = [root, ...descendantsOf(root, readProcessTableSync())]
  signalAll(systemProcessControl, root, pids, 'SIGTERM')
  const timer = setTimeout(() => {
    signalAll(systemProcessControl, root, pids, 'SIGKILL')
  }, 1500)
  timer.unref()
}

/** Shapes and validation for terminal (pseudo-terminal) IPC messages. */

export const PTY_LIMITS = {
  maxCols: 1000,
  maxRows: 500,
  /** Largest single write from the renderer (a big paste). */
  maxWriteBytes: 1024 * 1024
} as const

export interface PtySize {
  cols: number
  rows: number
}

export interface PtyCreateOptions extends PtySize {
  /** Folder the shell starts in. Defaults to the user's home folder. */
  cwd?: string
}

export interface PtyCreated {
  id: string
  /** Shell executable, e.g. /bin/zsh. */
  shell: string
}

export interface PtyDataEvent {
  id: string
  data: string
}

export interface PtyExitEvent {
  id: string
  exitCode: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isIntIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

export function parsePtySize(input: unknown): PtySize | null {
  if (!isRecord(input)) return null
  const { cols, rows } = input
  if (!isIntIn(cols, 1, PTY_LIMITS.maxCols) || !isIntIn(rows, 1, PTY_LIMITS.maxRows)) return null
  return { cols, rows }
}

export function parsePtyCreateOptions(input: unknown): PtyCreateOptions | null {
  const size = parsePtySize(input)
  if (!size || !isRecord(input)) return null
  const { cwd } = input
  if (cwd === undefined) return size
  if (typeof cwd !== 'string' || cwd.length === 0 || cwd.includes('\0')) return null
  return { ...size, cwd }
}

export function isPtyId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(value)
}

export function isPtyWrite(value: unknown): value is string {
  return typeof value === 'string' && value.length <= PTY_LIMITS.maxWriteBytes
}

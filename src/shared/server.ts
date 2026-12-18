/**
 * Helpers for a project's dev server: the command that starts it, a
 * suggestion read from package.json, and the address it prints when ready.
 */

export const SERVER_LIMITS = {
  maxCommandLength: 500
} as const

/** A command line typed by the user: one line, not empty, not too long. */
export function parseServerCommand(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const command = value.trim()
  if (command.length === 0 || command.length > SERVER_LIMITS.maxCommandLength) return null
  if (/[\0\r\n]/.test(command)) return null
  return command
}

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun'

/** Picks the package manager from the lockfiles in the project folder. */
export function packageManagerFor(files: readonly string[]): PackageManager {
  const has = (name: string): boolean => files.includes(name)
  if (has('pnpm-lock.yaml')) return 'pnpm'
  if (has('yarn.lock')) return 'yarn'
  if (has('bun.lock') || has('bun.lockb')) return 'bun'
  return 'npm'
}

/** Scripts that usually start a dev server, best first. */
const SERVER_SCRIPTS = ['dev', 'start', 'serve', 'develop'] as const

function runScript(manager: PackageManager, script: string): string {
  if (manager === 'npm') return script === 'start' ? 'npm start' : `npm run ${script}`
  if (manager === 'bun') return `bun run ${script}`
  return `${manager} ${script}`
}

/**
 * Suggests a server command from a parsed package.json and the names of the
 * files next to it, e.g. `npm run dev` or `pnpm dev`. Null when there's no
 * likely script.
 */
export function suggestServerCommand(
  packageJson: unknown,
  files: readonly string[]
): string | null {
  if (typeof packageJson !== 'object' || packageJson === null) return null
  const { scripts } = packageJson as { scripts?: unknown }
  if (typeof scripts !== 'object' || scripts === null) return null
  const script = SERVER_SCRIPTS.find(
    (name) => typeof (scripts as Record<string, unknown>)[name] === 'string'
  )
  return script ? runScript(packageManagerFor(files), script) : null
}

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g

/** Removes colors and other terminal escape codes. */
export function stripAnsi(text: string): string {
  return text.replace(ANSI, '')
}

const URL_PATTERN =
  /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.local)(?::\d{2,5})(?:\/[^\s'"`<>)]*)?/i

/** Hosts that mean "this machine"; a browser can't open 0.0.0.0 or [::]. */
function toBrowserUrl(raw: string): string | null {
  try {
    const url = new URL(raw.replace(/[.,;:]+$/, ''))
    if (url.hostname === '0.0.0.0' || url.hostname === '[::]') url.hostname = 'localhost'
    const port = Number(url.port)
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null
    return url.href
  } catch {
    return null
  }
}

/**
 * Finds the local address a dev server prints when it's ready, such as
 * Vite's "➜  Local:   http://localhost:5173/" or Next's "- Local: …".
 * Lines that say "Local" win over other addresses in the same output.
 */
export function findServerUrl(output: string): string | null {
  const lines = stripAnsi(output).split(/\r?\n|\r/)
  const local = lines.find((line) => /\blocal\b/i.test(line) && URL_PATTERN.test(line))
  const line = local ?? lines.find((candidate) => URL_PATTERN.test(candidate))
  const match = line?.match(URL_PATTERN)
  return match ? toBrowserUrl(match[0]) : null
}

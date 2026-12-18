import { userInfo } from 'node:os'

export interface ShellCommand {
  file: string
  args: string[]
}

/**
 * Picks the user's shell. On macOS and Linux it starts as a login shell,
 * like Terminal.app does, so /etc/zprofile (path_helper) and ~/.zprofile
 * run and the PATH matches what the user sees elsewhere, even when the
 * app was opened from the Finder with a minimal environment.
 */
export function resolveShell(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): ShellCommand {
  if (platform === 'win32') {
    return { file: env.COMSPEC ?? 'powershell.exe', args: [] }
  }
  const file = env.SHELL?.startsWith('/') ? env.SHELL : defaultShell(platform)
  return { file, args: ['-l'] }
}

function defaultShell(platform: NodeJS.Platform): string {
  if (platform === 'darwin') return '/bin/zsh'
  try {
    const shell = userInfo().shell
    if (shell?.startsWith('/')) return shell
  } catch {
    // userInfo() throws when the user has no passwd entry; fall through.
  }
  return '/bin/sh'
}

/** Variables Electron or our tooling set that must not leak into the user's shell. */
const STRIPPED = [/^ELECTRON_/, /^VITE_/, /^NODE_OPTIONS$/, /^CHROME_DESKTOP$/, /^GOOGLE_API_KEY$/]

export interface ShellEnvOptions {
  appVersion: string
  /** Where Claude Code's status line bridge writes, inside our shells only. */
  statusDir?: string
}

/** Environment for a new shell: the app's own, cleaned up, plus terminal identity. */
export function buildShellEnv(
  env: NodeJS.ProcessEnv,
  { appVersion, statusDir }: ShellEnvOptions
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) continue
    if (STRIPPED.some((pattern) => pattern.test(key))) continue
    result[key] = value
  }
  result.TERM = 'xterm-256color'
  result.COLORTERM = 'truecolor'
  result.TERM_PROGRAM = 'MeuTerminal'
  result.TERM_PROGRAM_VERSION = appVersion
  if (statusDir) result.MEU_TERMINAL_STATUS_DIR = statusDir
  else delete result.MEU_TERMINAL_STATUS_DIR
  // Apps opened from the Finder get no locale, which breaks UTF-8 in zsh.
  if (!result.LANG && !result.LC_ALL && !result.LC_CTYPE) result.LANG = 'en_US.UTF-8'
  return result
}

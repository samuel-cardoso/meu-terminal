import { execFile } from 'node:child_process'
import { readlink } from 'node:fs/promises'

/** Reads `lsof -Fn` output: the line that starts with "n" holds the path. */
export function parseLsofCwd(output: string): string | null {
  const line = output.split('\n').find((entry) => entry.startsWith('n/'))
  return line ? line.slice(1) : null
}

/**
 * The folder a process is in right now, or null when it can't be read.
 * Linux has it in /proc; macOS answers through lsof.
 */
export async function processCwd(
  pid: number,
  platform: NodeJS.Platform = process.platform
): Promise<string | null> {
  if (!Number.isInteger(pid) || pid <= 0) return null
  if (platform === 'linux') {
    try {
      return await readlink(`/proc/${String(pid)}/cwd`)
    } catch {
      return null
    }
  }
  if (platform !== 'darwin') return null
  return new Promise((resolve) => {
    execFile(
      '/usr/sbin/lsof',
      ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'],
      { timeout: 2000 },
      (error, stdout) => {
        resolve(error ? null : parseLsofCwd(stdout))
      }
    )
  })
}

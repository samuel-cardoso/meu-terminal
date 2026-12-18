import { open, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

/** How much of the end of a log file is read to find the latest numbers. */
export const TAIL_BYTES = 512 * 1024

/**
 * The last lines of a file, newest first. The first line of the read is
 * dropped when the read starts mid-file, since it's likely cut in half.
 */
export async function tailLines(path: string, bytes = TAIL_BYTES): Promise<string[]> {
  let handle
  try {
    handle = await open(path, 'r')
    const { size } = await handle.stat()
    const start = Math.max(0, size - bytes)
    const buffer = Buffer.alloc(size - start)
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, start)
    const lines = buffer.subarray(0, bytesRead).toString('utf8').split('\n')
    if (start > 0) lines.shift()
    return lines.filter((line) => line.trim() !== '').reverse()
  } catch {
    return []
  } finally {
    await handle?.close()
  }
}

export interface FileEntry {
  path: string
  mtime: number
}

/** The files in a folder that pass `keep`, newest first. Missing folders give none. */
export async function filesByAge(
  dir: string,
  keep: (name: string) => boolean
): Promise<FileEntry[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const entries = await Promise.all(
    names.filter(keep).map(async (name) => {
      const path = join(dir, name)
      try {
        const info = await stat(path)
        return info.isFile() ? { path, mtime: info.mtimeMs } : null
      } catch {
        return null
      }
    })
  )
  return entries.filter((entry) => entry !== null).sort((a, b) => b.mtime - a.mtime)
}

/** Sub-folder names, highest first, for folders named by date (2026, 12, 18). */
export async function foldersDescending(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
  } catch {
    return []
  }
}

export type Json = Record<string, unknown>

export function parseJsonObject(text: string): Json | null {
  try {
    const value = JSON.parse(text) as unknown
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Json)
      : null
  } catch {
    return null
  }
}

export const objectAt = (value: unknown): Json | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null

export const textAt = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null

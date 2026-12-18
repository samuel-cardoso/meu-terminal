import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/** Reads and parses a JSON file; returns undefined if it's missing or broken. */
export async function readJsonFile(filePath: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(filePath, 'utf8')) as unknown
  } catch {
    return undefined
  }
}

/**
 * Writes JSON to a temporary file and renames it over the real one, so a
 * crash mid-write can't leave a half-written file behind.
 */
export async function writeJsonFileAtomic(filePath: string, value: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${String(process.pid)}.tmp`
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await rename(tmp, filePath)
}

/**
 * Runs writes one after another, so an older snapshot can never land
 * after a newer one. A failed write doesn't block the next.
 */
export class WriteQueue {
  #tail: Promise<void> = Promise.resolve()

  run(write: () => Promise<void>): Promise<void> {
    this.#tail = this.#tail.catch(() => undefined).then(write)
    return this.#tail
  }

  /** Resolves once every write started so far has finished, failed or not. */
  idle(): Promise<void> {
    return this.#tail.catch(() => undefined)
  }
}

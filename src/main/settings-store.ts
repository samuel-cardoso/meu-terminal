import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import {
  applySettingsPatch,
  parseSettings,
  type Settings,
  type SettingsPatch
} from '@shared/settings'

/**
 * Keeps the user's settings in a JSON file. Reads never throw: a missing
 * or corrupt file yields the defaults. Writes go to a temporary file that
 * is then renamed over the real one, so a crash mid-write can't leave a
 * half-written file behind.
 */
export class SettingsStore {
  #settings: Settings = parseSettings(undefined)
  #writes: Promise<void> = Promise.resolve()

  constructor(private readonly filePath: string) {}

  get current(): Settings {
    return this.#settings
  }

  async load(): Promise<Settings> {
    try {
      const raw = await readFile(this.filePath, 'utf8')
      this.#settings = parseSettings(JSON.parse(raw))
    } catch {
      this.#settings = parseSettings(undefined)
    }
    return this.#settings
  }

  async update(patch: SettingsPatch): Promise<Settings> {
    this.#settings = applySettingsPatch(this.#settings, patch)
    const snapshot = this.#settings
    // Serialize writes so an older snapshot can never land after a newer one.
    this.#writes = this.#writes.catch(() => undefined).then(() => this.#write(snapshot))
    await this.#writes
    return snapshot
  }

  async #write(settings: Settings): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true })
    const tmp = `${this.filePath}.${process.pid}.tmp`
    await writeFile(tmp, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
    await rename(tmp, this.filePath)
  }
}

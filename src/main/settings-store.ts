import {
  applySettingsPatch,
  parseSettings,
  type Settings,
  type SettingsPatch
} from '@shared/settings'
import { readJsonFile, WriteQueue, writeJsonFileAtomic } from './json-file'

/**
 * Keeps the user's settings in a JSON file. Reads never throw: a missing
 * or corrupt file yields the defaults. Writes are atomic and in order.
 */
export class SettingsStore {
  #settings: Settings = parseSettings(undefined)
  readonly #writes = new WriteQueue()

  constructor(private readonly filePath: string) {}

  get current(): Settings {
    return this.#settings
  }

  async load(): Promise<Settings> {
    this.#settings = parseSettings(await readJsonFile(this.filePath))
    return this.#settings
  }

  async update(patch: SettingsPatch): Promise<Settings> {
    this.#settings = applySettingsPatch(this.#settings, patch)
    const snapshot = this.#settings
    await this.#writes.run(() => writeJsonFileAtomic(this.filePath, snapshot))
    return snapshot
  }

  /** Resolves once pending writes are on disk, so quitting can wait for them. */
  whenIdle(): Promise<void> {
    return this.#writes.idle()
  }
}

import {
  EMPTY_SAVED_SESSION,
  parseSavedSession,
  parseSession,
  type SavedSession
} from '@shared/session'
import { readJsonFile, WriteQueue, writeJsonFileAtomic } from './json-file'

/**
 * Keeps the saved session in `session.json`. Reads never throw: a missing
 * or broken file means nothing was saved. Writes are atomic and in order.
 */
export class SessionStore {
  #saved: SavedSession = { ...EMPTY_SAVED_SESSION }
  readonly #writes = new WriteQueue()

  constructor(
    private readonly filePath: string,
    private readonly now: () => number = Date.now
  ) {}

  get current(): SavedSession {
    return this.#saved
  }

  async load(): Promise<SavedSession> {
    this.#saved = parseSavedSession(await readJsonFile(this.filePath))
    return this.#saved
  }

  /** Saves a session from the page; throws when it isn't one. */
  async save(input: unknown): Promise<SavedSession> {
    const session = parseSession(input)
    if (!session) throw new Error('Invalid session')
    return this.#write({ ...this.#saved, session, savedAt: this.now() })
  }

  /** "Open like this": whether the next launch restores the session. */
  async setRestore(restore: boolean): Promise<SavedSession> {
    return this.#write({ ...this.#saved, restore })
  }

  whenIdle(): Promise<void> {
    return this.#writes.idle()
  }

  async #write(next: SavedSession): Promise<SavedSession> {
    this.#saved = next
    await this.#writes.run(() => writeJsonFileAtomic(this.filePath, next))
    return next
  }
}

import type { FileContent, FileWriteResult } from '@shared/files'

export type SessionStatus = 'loading' | 'ready' | 'binary' | 'tooLarge' | 'missing'

/**
 * saved: the disk has what the editor shows; pending: an edit waits for
 * its autosave; saving: a write is on its way; failed: the disk said no;
 * gone: the file was deleted while it had unsaved edits.
 */
export type SaveState = 'saved' | 'pending' | 'saving' | 'failed' | 'gone'

export interface SessionState {
  status: SessionStatus
  save: SaveState
  /** Size in bytes, for files too large to open. */
  size: number | null
  /**
   * True when the file changed on disk while it was being edited here.
   * Autosave waits until the person keeps one of the two versions.
   */
  conflict: boolean
  /** Goes up whenever the text came from disk and should replace the editor's. */
  revision: number
}

export interface FileSessionApi {
  read(projectId: string, path: string): Promise<FileContent>
  write(
    projectId: string,
    path: string,
    content: string,
    baseMtimeMs: number
  ): Promise<FileWriteResult>
}

export interface FileSessionOptions {
  api: FileSessionApi
  projectId: string
  path: string
  /** Quiet time after the last keystroke before saving. */
  autosaveMs?: number
  /** For this long after a keystroke, a change on disk asks before replacing the text. */
  typingMs?: number
  now?: () => number
}

export const AUTOSAVE_MS = 500
export const TYPING_MS = 2000

/**
 * One open file: loads it, saves edits shortly after typing stops, and
 * follows changes made on disk by other programs. A change on disk
 * replaces the text when nobody is typing; otherwise it waits for the
 * person to choose which version to keep.
 */
export class FileSession {
  readonly projectId: string
  readonly path: string
  private readonly api: FileSessionApi
  private readonly autosaveMs: number
  private readonly typingMs: number
  private readonly now: () => number
  private readonly listeners = new Set<(state: SessionState) => void>()
  private current: SessionState = {
    status: 'loading',
    save: 'saved',
    size: null,
    conflict: false,
    revision: 0
  }
  /** The editor's text. */
  private buffer = ''
  /** The text the disk has, as far as we know. */
  private saved = ''
  private mtimeMs = 0
  private lastEdit = Number.NEGATIVE_INFINITY
  private timer: ReturnType<typeof setTimeout> | null = null
  private writing: Promise<void> | null = null
  /** The disk's version while a conflict is open. */
  private disk: { content: string; mtimeMs: number } | null = null
  private disposed = false

  constructor(options: FileSessionOptions) {
    this.api = options.api
    this.projectId = options.projectId
    this.path = options.path
    this.autosaveMs = options.autosaveMs ?? AUTOSAVE_MS
    this.typingMs = options.typingMs ?? TYPING_MS
    this.now = options.now ?? Date.now
  }

  get state(): SessionState {
    return this.current
  }

  /** The text to show in the editor. */
  get text(): string {
    return this.buffer
  }

  /** The disk's version while a conflict is open. */
  get diskText(): string | null {
    return this.disk?.content ?? null
  }

  /** True when the editor has edits the disk doesn't. */
  get dirty(): boolean {
    return this.buffer !== this.saved
  }

  subscribe(listener: (state: SessionState) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  async load(): Promise<void> {
    const file = await this.read()
    if (file) this.takeFromDisk(file)
  }

  /** The editor's text changed. */
  edit(text: string): void {
    if (this.disposed || text === this.buffer) return
    this.buffer = text
    this.lastEdit = this.now()
    if (this.current.conflict) return
    if (!this.dirty) {
      this.clearTimer()
      if (this.current.save === 'pending') this.update({ save: 'saved' })
      return
    }
    if (this.current.save !== 'gone') this.update({ save: 'pending' })
    this.schedule()
  }

  /** Something in the project folder changed: see whether it was this file. */
  async diskChanged(): Promise<void> {
    if (this.writing) await this.writing
    const file = await this.read()
    if (!file || this.disposed) return
    if (this.current.status !== 'ready' || file.kind !== 'text') {
      if (this.current.status === 'ready' && this.dirty && file.kind === 'missing') {
        this.clearTimer()
        this.update({ save: 'gone' })
        return
      }
      this.takeFromDisk(file)
      return
    }
    if (this.current.save === 'gone') this.update({ save: this.dirty ? 'pending' : 'saved' })
    if (file.content === this.buffer) {
      // Already what the editor shows (often our own save coming back).
      this.mtimeMs = file.mtimeMs
      this.saved = file.content
      this.disk = null
      this.clearTimer()
      this.update({ save: 'saved', conflict: false })
      return
    }
    if (file.content === this.saved) {
      // Touched but not changed.
      this.mtimeMs = file.mtimeMs
      return
    }
    if (this.dirty || this.now() - this.lastEdit < this.typingMs) {
      this.clearTimer()
      this.disk = { content: file.content, mtimeMs: file.mtimeMs }
      this.update({ conflict: true })
      return
    }
    this.replace(file.content, file.mtimeMs)
  }

  /** Conflict: keep the disk's version and drop the edits made here. */
  useDisk(): void {
    if (!this.disk) return
    const { content, mtimeMs } = this.disk
    this.disk = null
    this.replace(content, mtimeMs)
    this.update({ conflict: false })
  }

  /** Conflict: keep the edits made here and save them over the disk's version. */
  async keepMine(): Promise<void> {
    if (!this.disk) return
    this.saved = this.disk.content
    this.mtimeMs = this.disk.mtimeMs
    this.disk = null
    this.update({ conflict: false, save: this.dirty ? 'pending' : 'saved' })
    await this.save()
  }

  /** Saves now whatever is waiting. Nothing is written while a conflict is open. */
  async flush(): Promise<void> {
    this.clearTimer()
    if (this.current.conflict || this.current.save === 'gone') return
    await this.save()
  }

  /** Saves what's waiting, then stops listening. */
  async dispose(): Promise<void> {
    await this.flush()
    this.disposed = true
    this.listeners.clear()
  }

  private async read(): Promise<FileContent | null> {
    try {
      return await this.api.read(this.projectId, this.path)
    } catch {
      return null
    }
  }

  private takeFromDisk(file: FileContent): void {
    if (this.disposed) return
    switch (file.kind) {
      case 'text':
        this.disk = null
        this.replace(file.content, file.mtimeMs)
        this.update({ status: 'ready', conflict: false, size: null })
        break
      case 'tooLarge':
        this.update({ status: 'tooLarge', size: file.size })
        break
      case 'binary':
      case 'missing':
        this.update({ status: file.kind })
        break
    }
  }

  private replace(content: string, mtimeMs: number): void {
    this.clearTimer()
    this.buffer = content
    this.saved = content
    this.mtimeMs = mtimeMs
    this.update({ save: 'saved', revision: this.current.revision + 1 })
  }

  private schedule(): void {
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.timer = null
      void this.save()
    }, this.autosaveMs)
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private async save(): Promise<void> {
    while (this.writing) await this.writing
    if (!this.dirty || this.current.status !== 'ready' || this.current.conflict) return
    const run = this.write(this.buffer)
    this.writing = run
    try {
      await run
    } finally {
      this.writing = null
    }
  }

  private async write(content: string): Promise<void> {
    this.update({ save: 'saving' })
    let result: FileWriteResult
    try {
      result = await this.api.write(this.projectId, this.path, content, this.mtimeMs)
    } catch {
      result = { ok: false, reason: 'failed' }
    }
    if (result.ok) {
      this.mtimeMs = result.mtimeMs
      this.saved = content
      if (this.dirty) {
        this.update({ save: 'pending' })
        this.schedule()
      } else {
        this.update({ save: 'saved' })
      }
      return
    }
    if (result.reason === 'missing') {
      this.update({ save: 'gone' })
      return
    }
    if (result.reason === 'failed') {
      this.update({ save: 'failed' })
      return
    }
    // Someone wrote the file after we read it.
    const file = await this.read()
    if (file?.kind !== 'text') {
      this.update({ save: file?.kind === 'missing' ? 'gone' : 'failed' })
      return
    }
    if (file.content === content) {
      this.mtimeMs = file.mtimeMs
      this.saved = content
      this.update({ save: this.dirty ? 'pending' : 'saved' })
      if (this.dirty) this.schedule()
      return
    }
    this.disk = { content: file.content, mtimeMs: file.mtimeMs }
    this.update({ save: 'pending', conflict: true })
  }

  private update(patch: Partial<SessionState>): void {
    this.current = { ...this.current, ...patch }
    for (const listener of this.listeners) listener(this.current)
  }
}

/** Every open file, so the window can save them all before it closes. */
const open = new Set<FileSession>()

export function track(session: FileSession): () => void {
  open.add(session)
  return () => {
    open.delete(session)
  }
}

export async function flushAll(): Promise<void> {
  await Promise.all([...open].map((session) => session.flush()))
}

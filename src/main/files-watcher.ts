import { watch, type FSWatcher } from 'node:fs'
import { join } from 'node:path'
import type { FilesSnapshot, FilesTouched } from '@shared/files'

export interface WatchHandle {
  /** Tells the watcher which folders hold files now (used where it can't recurse). */
  sync(folders: readonly string[]): void
  close(): void
}

/** Watches a folder and reports changed paths, relative to it when known. */
export type WatchFn = (root: string, onChange: (relative: string | null) => void) => WatchHandle

/** Past this many changed paths in one burst, the window just hears "many". */
const MAX_TOUCHED_PATHS = 500

/** Linux watches folder by folder; this caps how many. */
const MAX_WATCHED_FOLDERS = 4000

/**
 * Changes that can't alter what the panel shows: dependencies and git's
 * own bookkeeping. Git's index and HEAD still count, because staging,
 * committing and switching branches change them.
 */
export function isIgnoredChange(relative: string | null): boolean {
  if (!relative) return false
  const parts = relative.split(/[\\/]/)
  if (parts.includes('node_modules')) return true
  if (parts[0] === '.git')
    return !(parts.length === 2 && (parts[1] === 'index' || parts[1] === 'HEAD'))
  return false
}

/** Every folder that holds one of the files, the root ("") included. */
export function foldersOf(files: readonly string[]): string[] {
  const folders = new Set([''])
  for (const file of files) {
    let index = file.lastIndexOf('/')
    while (index > 0) {
      const folder = file.slice(0, index)
      if (folders.has(folder)) break
      folders.add(folder)
      index = folder.lastIndexOf('/')
    }
  }
  return [...folders].sort()
}

/**
 * The system's own file watching. macOS and Windows watch a whole tree in
 * one go; Linux gets one watcher per folder that holds listed files, so
 * ignored folders such as node_modules are never watched at all.
 */
export function nativeWatch(platform: NodeJS.Platform): WatchFn {
  return (root, onChange) => {
    if (platform === 'darwin' || platform === 'win32') {
      let watcher: FSWatcher | null = null
      try {
        watcher = watch(root, { recursive: true }, (_event, filename) => {
          onChange(filename ?? null)
        })
        watcher.on('error', () => {
          watcher?.close()
        })
      } catch {
        watcher = null
      }
      return {
        sync: () => undefined,
        close: () => {
          watcher?.close()
        }
      }
    }

    const watchers = new Map<string, FSWatcher>()
    const add = (folder: string): void => {
      try {
        const watcher = watch(join(root, folder), (_event, filename) => {
          onChange(filename ? (folder ? `${folder}/${filename}` : filename) : null)
        })
        watcher.on('error', () => {
          watcher.close()
          watchers.delete(folder)
        })
        watchers.set(folder, watcher)
      } catch {
        // The folder may be gone already; the next refresh catches up.
      }
    }
    return {
      sync: (folders) => {
        const wanted = new Set(['.git', ...folders.slice(0, MAX_WATCHED_FOLDERS)])
        for (const [folder, watcher] of watchers) {
          if (!wanted.has(folder)) {
            watcher.close()
            watchers.delete(folder)
          }
        }
        for (const folder of wanted) if (!watchers.has(folder)) add(folder)
      },
      close: () => {
        for (const watcher of watchers.values()) watcher.close()
        watchers.clear()
      }
    }
  }
}

interface Entry {
  ownerId: number
  projectId: string
  root: string
  refs: number
  handle: WatchHandle | null
  timer: ReturnType<typeof setTimeout> | null
  running: boolean
  dirty: boolean
  closed: boolean
  last: string
  /** Paths changed since the window last heard, or null for "can't tell". */
  touched: Set<string> | null
}

export interface FilesWatcherDeps {
  read: (projectId: string, root: string) => Promise<FilesSnapshot>
  watch: WatchFn
  send: (ownerId: number, snapshot: FilesSnapshot) => void
  /**
   * Hears which paths changed in each burst, even when the list itself
   * looks the same (an edit that keeps the line counts, say). Open editors
   * use it to notice changes made by other programs.
   */
  touched?: (ownerId: number, event: FilesTouched) => void
  /** How long to wait after the last change before reading again. */
  delayMs?: number
}

/**
 * Keeps each open project's file list current. Bursts of changes (a
 * branch switch, an agent writing many files) are folded into one read,
 * and the window only hears about it when something it shows changed.
 */
export class FilesWatcher {
  readonly #entries = new Map<string, Entry>()
  readonly #deps: FilesWatcherDeps
  readonly #delay: number

  constructor(deps: FilesWatcherDeps) {
    this.#deps = deps
    this.#delay = deps.delayMs ?? 250
  }

  get size(): number {
    return this.#entries.size
  }

  /** Starts watching (or adds a reader) and returns the current snapshot. */
  async open(ownerId: number, projectId: string, root: string): Promise<FilesSnapshot> {
    const key = `${String(ownerId)}:${projectId}`
    const existing = this.#entries.get(key)
    if (existing?.root === root) {
      existing.refs++
      const snapshot = await this.#deps.read(projectId, root)
      existing.last = JSON.stringify(snapshot)
      return snapshot
    }
    if (existing) this.#dispose(key, existing)

    const entry: Entry = {
      ownerId,
      projectId,
      root,
      refs: 1,
      handle: null,
      timer: null,
      running: false,
      dirty: false,
      closed: false,
      last: '',
      touched: new Set()
    }
    this.#entries.set(key, entry)
    const snapshot = await this.#deps.read(projectId, root)
    if (entry.closed) return snapshot
    entry.last = JSON.stringify(snapshot)
    entry.handle = this.#deps.watch(root, (relative) => {
      if (isIgnoredChange(relative)) return
      if (relative === null) entry.touched = null
      else entry.touched?.add(relative.replaceAll('\\', '/'))
      this.#schedule(entry)
    })
    entry.handle.sync(foldersOf(snapshot.files))
    return snapshot
  }

  close(ownerId: number, projectId: string): void {
    const key = `${String(ownerId)}:${projectId}`
    const entry = this.#entries.get(key)
    if (!entry) return
    entry.refs--
    if (entry.refs <= 0) this.#dispose(key, entry)
  }

  closeOwnedBy(ownerId: number): void {
    for (const [key, entry] of this.#entries) {
      if (entry.ownerId === ownerId) this.#dispose(key, entry)
    }
  }

  closeAll(): void {
    for (const [key, entry] of this.#entries) this.#dispose(key, entry)
  }

  #dispose(key: string, entry: Entry): void {
    entry.closed = true
    if (entry.timer) clearTimeout(entry.timer)
    entry.handle?.close()
    this.#entries.delete(key)
  }

  #schedule(entry: Entry): void {
    if (entry.closed) return
    if (entry.timer) clearTimeout(entry.timer)
    entry.timer = setTimeout(() => {
      entry.timer = null
      this.#reportTouched(entry)
      void this.#refresh(entry)
    }, this.#delay)
  }

  #reportTouched(entry: Entry): void {
    const touched = entry.touched
    entry.touched = new Set()
    if (touched?.size === 0) return
    const paths = touched && touched.size <= MAX_TOUCHED_PATHS ? [...touched].sort() : null
    this.#deps.touched?.(entry.ownerId, { projectId: entry.projectId, paths })
  }

  async #refresh(entry: Entry): Promise<void> {
    if (entry.running) {
      entry.dirty = true
      return
    }
    entry.running = true
    try {
      const snapshot = await this.#deps.read(entry.projectId, entry.root)
      const text = JSON.stringify(snapshot)
      if (!entry.closed && text !== entry.last) {
        entry.last = text
        entry.handle?.sync(foldersOf(snapshot.files))
        this.#deps.send(entry.ownerId, snapshot)
      }
    } catch {
      // The folder may be mid-change or gone; the next change tries again.
    } finally {
      entry.running = false
      if (entry.dirty) {
        entry.dirty = false
        this.#schedule(entry)
      }
    }
  }
}

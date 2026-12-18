/**
 * What the file panel shows: the project's files (as git sees them, so
 * ignored files stay out) and how each changed file differs from the last
 * commit. Paths always use "/" and are relative to the project folder.
 */

export type ChangeKind = 'modified' | 'added' | 'deleted'

export interface FileChange {
  path: string
  kind: ChangeKind
  /** Lines added, or null for binary or very large files. */
  added: number | null
  /** Lines removed, or null for binary or very large files. */
  removed: number | null
}

/**
 * A folder a home-folder shell is in, which the file panel then shows.
 * Its id stands in for a project's id in the files API.
 */
export interface ShellFolder {
  id: string
  root: string
  name: string
}

export interface FilesSnapshot {
  projectId: string
  /** Every file to show, sorted, deleted files included. */
  files: string[]
  changes: FileChange[]
  /** Current branch, a short commit id when detached, or null outside git. */
  branch: string | null
  /** Whether the folder is a git repository. */
  git: boolean
  /** True when the folder had more files than {@link FILES_LIMIT}. */
  truncated: boolean
}

/** Paths that just changed in a watched project folder. */
export interface FilesTouched {
  projectId: string
  /** Relative paths, or null when too many changed to list or the system didn't say. */
  paths: string[] | null
}

/** The most files the panel lists for one project. */
export const FILES_LIMIT = 50_000

/** One letter per kind, as in `git status`. */
export const CHANGE_LETTER: Readonly<Record<ChangeKind, 'M' | 'A' | 'D'>> = Object.freeze({
  modified: 'M',
  added: 'A',
  deleted: 'D'
})

/** The file's name: the part after the last "/". */
export function baseName(path: string): string {
  const index = path.lastIndexOf('/')
  return index === -1 ? path : path.slice(index + 1)
}

/** The lowercase extension without the dot, or "" when there is none. */
export function extensionOf(path: string): string {
  const name = baseName(path)
  // ".env", ".env.local" and ".env.example" are all environment files.
  if (name === '.env' || name.startsWith('.env.')) return 'env'
  const dot = name.lastIndexOf('.')
  // ".env" and ".gitignore" are names, not extensions; treat them as such.
  if (dot <= 0) return name.startsWith('.') ? name.slice(1).toLowerCase() : ''
  return name.slice(dot + 1).toLowerCase()
}

/** Files bigger than this open as a note instead of in the editor. */
export const EDITABLE_FILE_LIMIT = 5 * 1024 * 1024

/** A file read for the editor. */
export type FileContent =
  | { kind: 'text'; content: string; mtimeMs: number }
  /** Not text: has NUL bytes or isn't valid UTF-8. */
  | { kind: 'binary' }
  | { kind: 'tooLarge'; size: number }
  /** Gone from disk, or not a regular file. */
  | { kind: 'missing' }

/** What happened to a save. */
export type FileWriteResult =
  | { ok: true; mtimeMs: number }
  /**
   * changed: someone else wrote the file after we last read it, so nothing
   * was written; missing: the file is gone; failed: the disk said no.
   */
  | { ok: false; reason: 'changed' | 'missing' | 'failed' }

/** The longest relative path accepted from the page. */
const MAX_PATH_LENGTH = 4096

/**
 * True for a path the page may ask about: relative, "/"-separated, with no
 * empty, "." or ".." parts. The main process still checks that it resolves
 * inside the project folder.
 */
export function isProjectFilePath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_PATH_LENGTH) {
    return false
  }
  if (value.includes('\0') || value.includes('\\') || value.startsWith('/')) return false
  return value.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}

/** True for file text the page may ask to save. */
export function isFileText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= EDITABLE_FILE_LIMIT
}

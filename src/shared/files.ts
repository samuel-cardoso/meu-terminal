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

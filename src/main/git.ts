import { execFile } from 'node:child_process'
import { open, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { FILES_LIMIT, type ChangeKind, type FileChange, type FilesSnapshot } from '@shared/files'

const execFileAsync = promisify(execFile)

/** Git's id for a tree with nothing in it, for repositories without commits. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

/** Untracked files bigger than this aren't read to count their lines. */
const COUNT_LINES_LIMIT = 512 * 1024

/** At most this many untracked files get their lines counted per refresh. */
const MAX_COUNTED_FILES = 500

/** Folders skipped when listing a folder that isn't a git repository. */
const SKIPPED_FOLDERS = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.turbo',
  '.cache',
  '.venv',
  'venv',
  '__pycache__',
  'target',
  'Pods',
  'DerivedData'
])

export type GitRunner = (args: string[], cwd: string) => Promise<string>

/**
 * Runs git without touching the index lock (so it never gets in the way of
 * the user's own git commands) and with stable, untranslated output.
 */
export const runGit: GitRunner = async (args, cwd) => {
  const { stdout } = await execFileAsync('git', ['-c', 'core.quotepath=off', ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 20_000,
    windowsHide: true,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' }
  })
  return stdout
}

/** Splits git's NUL-separated output, dropping the empty tail. */
export function splitNul(output: string): string[] {
  return output.split('\0').filter((entry) => entry.length > 0)
}

/** Drops the repository prefix; returns null for paths outside the project. */
function withinPrefix(path: string, prefix: string): string | null {
  if (prefix === '') return path
  return path.startsWith(prefix) ? path.slice(prefix.length) : null
}

function kindOf(code: string): ChangeKind {
  const [x = ' ', y = ' '] = code
  if (code === '??') return 'added'
  if (x === 'D' || y === 'D') return 'deleted'
  if (x === 'A' || x === 'R' || x === 'C') return 'added'
  return 'modified'
}

/**
 * Reads `git status --porcelain=v1 -z`. Its paths are relative to the
 * repository root, so `prefix` (from `git rev-parse --show-prefix`) is
 * removed and anything outside the project folder is left out.
 */
export function parseStatus(output: string, prefix = ''): Map<string, ChangeKind> {
  const entries = splitNul(output)
  const result = new Map<string, ChangeKind>()
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index] ?? ''
    if (entry.length < 4) continue
    const code = entry.slice(0, 2)
    const path = withinPrefix(entry.slice(3), prefix)
    const renamed = code.startsWith('R')
    if (renamed || code.startsWith('C')) {
      // Renames and copies are followed by the original path.
      index++
      const original = withinPrefix(entries[index] ?? '', prefix)
      if (renamed && original) result.set(original, 'deleted')
    }
    if (path) result.set(path, kindOf(code))
  }
  return result
}

export interface LineCounts {
  added: number | null
  removed: number | null
}

/**
 * Reads `git diff --numstat -z`. Binary files report "-" and become null.
 * A rename is written as counts, an empty path, then the old and new path.
 */
export function parseNumstat(output: string): Map<string, LineCounts> {
  const entries = splitNul(output)
  const result = new Map<string, LineCounts>()
  const count = (value: string | undefined): number | null =>
    value === undefined || value === '-' ? null : Number(value)
  for (let index = 0; index < entries.length; index++) {
    const [added, removed, ...rest] = (entries[index] ?? '').split('\t')
    let path = rest.join('\t')
    if (path === '') {
      index += 2
      path = entries[index] ?? ''
    }
    if (path) result.set(path, { added: count(added), removed: count(removed) })
  }
  return result
}

/** Counts lines in a small text file; null for binary or big files. */
export async function countLines(file: string): Promise<number | null> {
  let handle
  try {
    handle = await open(file, 'r')
    const { size } = await handle.stat()
    if (size > COUNT_LINES_LIMIT) return null
    const buffer = Buffer.alloc(size)
    await handle.read(buffer, 0, size, 0)
    if (buffer.includes(0)) return null
    if (size === 0) return 0
    let lines = 0
    for (const byte of buffer) if (byte === 10) lines++
    return buffer[size - 1] === 10 ? lines : lines + 1
  } catch {
    return null
  } finally {
    await handle?.close()
  }
}

/** Lists a plain folder, skipping dependency and build folders. */
export async function listFolder(
  root: string,
  limit = FILES_LIMIT
): Promise<{ files: string[]; truncated: boolean }> {
  const files: string[] = []
  const pending = ['']
  let truncated = false
  while (pending.length > 0) {
    const folder = pending.shift() ?? ''
    let entries
    try {
      entries = await readdir(join(root, folder), { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const path = folder ? `${folder}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(entry.name)) pending.push(path)
      } else if (entry.isFile() || entry.isSymbolicLink()) {
        if (files.length >= limit) {
          truncated = true
          pending.length = 0
          break
        }
        files.push(path)
      }
    }
  }
  return { files: files.sort(), truncated }
}

async function branchOf(git: GitRunner, root: string): Promise<string | null> {
  try {
    return (await git(['symbolic-ref', '--quiet', '--short', 'HEAD'], root)).trim() || null
  } catch {
    try {
      return (await git(['rev-parse', '--short', 'HEAD'], root)).trim() || null
    } catch {
      return null
    }
  }
}

/**
 * Everything the file panel needs for one folder: its files, what changed
 * since the last commit with line counts, and the branch.
 */
export async function readProjectFiles(
  projectId: string,
  root: string,
  git: GitRunner = runGit,
  limit = FILES_LIMIT
): Promise<FilesSnapshot> {
  let prefix: string
  try {
    const [inside = '', shownPrefix = ''] = (
      await git(['rev-parse', '--is-inside-work-tree', '--show-prefix'], root)
    ).split('\n')
    if (inside.trim() !== 'true') throw new Error('Not a work tree')
    prefix = shownPrefix.trim()
  } catch {
    const listed = await listFolder(root, limit)
    return { projectId, ...listed, changes: [], branch: null, git: false }
  }

  const hasHead = await git(['rev-parse', '--verify', '--quiet', 'HEAD'], root).then(
    () => true,
    () => false
  )
  const [listed, status, numstat, branch] = await Promise.all([
    git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root),
    git(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', '.'], root),
    git(['diff', '--numstat', '-z', '--relative', hasHead ? 'HEAD' : EMPTY_TREE, '--'], root),
    branchOf(git, root)
  ])

  const kinds = parseStatus(status, prefix)
  const counts = parseNumstat(numstat)
  const all = new Set(splitNul(listed))
  // A file removed with `git rm` is gone from the index too; keep showing it.
  for (const [path, kind] of kinds) if (kind === 'deleted') all.add(path)

  const sorted = [...all].sort()
  const truncated = sorted.length > limit
  const files = truncated ? sorted.slice(0, limit) : sorted

  const changes: FileChange[] = []
  let counted = 0
  for (const [path, kind] of [...kinds].sort(([a], [b]) => (a < b ? -1 : 1))) {
    let lines: LineCounts = counts.get(path) ?? { added: null, removed: null }
    // New files git doesn't track yet: count their lines, up to a point.
    if (!counts.has(path) && kind === 'added' && counted++ < MAX_COUNTED_FILES) {
      lines = { added: await countLines(join(root, path)), removed: 0 }
    }
    changes.push({ path, kind, ...lines })
  }
  return { projectId, files, changes, branch, git: true, truncated }
}

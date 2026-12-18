import { execFile } from 'node:child_process'
import { open, realpath, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { EDITABLE_FILE_LIMIT, type FileContent, type FileWriteResult } from '@shared/files'

/** True when `child` is `root` itself or somewhere below it. */
export function isInside(root: string, child: string): boolean {
  const path = relative(root, child)
  return path === '' || (!path.startsWith(`..${sep}`) && path !== '..' && !isAbsolute(path))
}

/**
 * The real location of a file in the project folder, or null when it's
 * missing or when it (or a link on the way) leads out of the folder.
 * `relativePath` must already have passed isProjectFilePath.
 */
export async function resolveProjectFile(
  root: string,
  relativePath: string
): Promise<string | null> {
  try {
    const realRoot = await realpath(root)
    const candidate = resolve(realRoot, ...relativePath.split('/'))
    if (!isInside(realRoot, candidate)) return null
    const real = await realpath(candidate)
    return isInside(realRoot, real) && real !== realRoot ? real : null
  } catch {
    return null
  }
}

/** Looks for NUL bytes and invalid UTF-8, which mean the file isn't text. */
export function decodeText(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** Reads a project file for the editor. */
export async function readProjectFile(root: string, relativePath: string): Promise<FileContent> {
  const file = await resolveProjectFile(root, relativePath)
  if (!file) return { kind: 'missing' }
  try {
    const info = await stat(file)
    if (!info.isFile()) return { kind: 'missing' }
    if (info.size > EDITABLE_FILE_LIMIT) return { kind: 'tooLarge', size: info.size }
    const handle = await open(file, 'r')
    try {
      const bytes = await handle.readFile()
      const content = decodeText(bytes)
      if (content === null) return { kind: 'binary' }
      return { kind: 'text', content, mtimeMs: info.mtimeMs }
    } finally {
      await handle.close()
    }
  } catch {
    return { kind: 'missing' }
  }
}

/**
 * Saves editor text over an existing project file. `baseMtimeMs` is the
 * file's time when the editor last read or wrote it: if the file changed
 * since then, nothing is written and the editor decides what to keep.
 */
export async function writeProjectFile(
  root: string,
  relativePath: string,
  content: string,
  baseMtimeMs: number
): Promise<FileWriteResult> {
  const file = await resolveProjectFile(root, relativePath)
  if (!file) return { ok: false, reason: 'missing' }
  try {
    const before = await stat(file)
    if (!before.isFile()) return { ok: false, reason: 'missing' }
    if (before.mtimeMs !== baseMtimeMs) return { ok: false, reason: 'changed' }
    // Written in place, so the file keeps its permissions, owner and links.
    await writeFile(file, content, 'utf8')
    return { ok: true, mtimeMs: (await stat(file)).mtimeMs }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

export type ShowRunner = (args: string[], cwd: string) => Promise<Uint8Array>

const runGitShow: ShowRunner = (args, cwd) =>
  new Promise((done, fail) => {
    execFile(
      'git',
      ['-c', 'core.quotepath=off', ...args],
      {
        cwd,
        encoding: 'buffer',
        maxBuffer: EDITABLE_FILE_LIMIT + 1024,
        timeout: 20_000,
        windowsHide: true,
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' }
      },
      (error, stdout) => {
        if (error) fail(new Error(error.message, { cause: error }))
        else done(stdout)
      }
    )
  })

/**
 * The file as of the last commit, to compare against. Null when the file is
 * new, the folder isn't in git, or the old version isn't text.
 */
export async function readOriginal(
  root: string,
  relativePath: string,
  run: ShowRunner = runGitShow
): Promise<string | null> {
  try {
    // "HEAD:./path" is relative to the folder git runs in, which may be
    // anywhere inside the repository.
    const bytes = await run(['show', `HEAD:./${relativePath}`], root)
    return decodeText(bytes)
  } catch {
    return null
  }
}

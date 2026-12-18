import { homedir } from 'node:os'
import { basename, dirname, relative, resolve, sep } from 'node:path'
import type { ShellFolder } from '@shared/files'
import { runGit, type GitRunner } from './git'

/**
 * The folder whose files the home folder's panel shows for a shell in
 * `cwd`: the git repository it's in, or else the folder itself. The home
 * folder, the disk's root and anything above home show none, since their
 * trees would be the whole disk. `homes` takes home both as written and
 * with links resolved, since the shell's folder comes with links resolved
 * (on macOS /var is really /private/var).
 */
export async function folderForShell(
  cwd: string,
  homes: string | readonly string[] = homedir(),
  git: GitRunner = runGit
): Promise<string | null> {
  const folder = resolve(cwd)
  const top = await git(['rev-parse', '--show-toplevel'], folder).then(
    (output) => output.trim() || null,
    () => null
  )
  const root = top ? resolve(top) : folder
  if (root === dirname(root)) return null
  // Home itself, or a folder that holds home, such as /Users.
  const holdsHome = (typeof homes === 'string' ? [homes] : homes).some((home) => {
    const fromRoot = relative(root, resolve(home))
    return fromRoot === '' || (!fromRoot.startsWith('..') && !fromRoot.startsWith(sep))
  })
  return holdsHome ? null : root
}

/**
 * The folders that home-folder shells were found in, each under an id of
 * its own. Files are only ever read under a folder the main process found
 * itself, never one a window names.
 */
export class ShellFolders {
  readonly #ids = new Map<string, string>()
  readonly #roots = new Map<string, string>()

  /** The folder's id, the same one each time for the same folder. */
  add(root: string): ShellFolder {
    let id = this.#ids.get(root)
    if (id === undefined) {
      id = `shell-${String(this.#ids.size + 1)}`
      this.#ids.set(root, id)
      this.#roots.set(id, root)
    }
    return { id, root, name: basename(root) }
  }

  rootOf(id: string): string | undefined {
    return this.#roots.get(id)
  }
}

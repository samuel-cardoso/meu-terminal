import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import addons from './meu-terminal.zsh?raw'
import zprofile from './zprofile.zsh?raw'
import zshenv from './zshenv.zsh?raw'
import zshrc from './zshrc.zsh?raw'

/**
 * zsh startup files that run the user's own files first and then add
 * Meu Terminal's features (suggestions from history, selecting with Shift).
 * zsh finds them through ZDOTDIR; the last one hands ZDOTDIR back.
 */
export const ZSH_FILES: Readonly<Record<string, string>> = {
  '.zshenv': zshenv,
  '.zprofile': zprofile,
  '.zshrc': zshrc,
  'meu-terminal.zsh': addons
}

export function isZsh(shell: string): boolean {
  return basename(shell) === 'zsh'
}

/** Writes the files into `dir`, leaving ones that are already up to date. */
export async function writeZshIntegration(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true })
  for (const [name, text] of Object.entries(ZSH_FILES)) {
    const path = join(dir, name)
    const current = await readFile(path, 'utf8').catch(() => null)
    if (current !== text) await writeFile(path, text, { mode: 0o644 })
  }
}

export interface ZshIntegrationOptions {
  dir: string
  /** Grey suggestions from history while typing. */
  suggestions: boolean
}

/** Variables that make zsh load the files in `dir`. */
export function zshIntegrationEnv(
  env: Readonly<Record<string, string>>,
  { dir, suggestions }: ZshIntegrationOptions
): Record<string, string> {
  const own = env.ZDOTDIR
  const result: Record<string, string> = {
    ...env,
    ZDOTDIR: dir,
    MEU_TERMINAL_USER_ZDOTDIR: own ?? env.HOME ?? '',
    MEU_TERMINAL_SUGGEST: suggestions ? '1' : '0'
  }
  if (own === undefined) result.MEU_TERMINAL_ZDOTDIR_UNSET = '1'
  else delete result.MEU_TERMINAL_ZDOTDIR_UNSET
  return result
}

import { sep } from 'node:path'

/**
 * Writes `file` the way the project spells its folder. Agents report real
 * paths (macOS's /var is /private/var, and a project may be opened through a
 * symlink), while the project list keeps the path the user picked, so a file
 * under `realRoot` is moved back under `root`.
 */
export function spellUnder(file: string, realRoot: string, root: string): string {
  if (realRoot === root) return file
  const prefix = realRoot.endsWith(sep) ? realRoot : `${realRoot}${sep}`
  if (!file.startsWith(prefix)) return file
  const rest = file.slice(prefix.length)
  return root.endsWith(sep) ? `${root}${rest}` : `${root}${sep}${rest}`
}

// node-pty runs a small `spawn-helper` program to start shells on macOS.
// Its npm package ships that file without the executable bit, and newer
// npm versions skip dependency install scripts, so nothing fixes it. A
// shell then fails to start with "posix_spawnp failed". Make it runnable.
import { chmod, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', 'node_modules', 'node-pty')

async function helpers() {
  const found = [join(root, 'build', 'Release', 'spawn-helper')]
  try {
    for (const name of await readdir(join(root, 'prebuilds'))) {
      if (name.startsWith('darwin-')) found.push(join(root, 'prebuilds', name, 'spawn-helper'))
    }
  } catch {
    // No prebuilds folder: nothing else to fix.
  }
  return found
}

for (const path of await helpers()) {
  try {
    const { mode } = await stat(path)
    if ((mode & 0o111) !== 0o111) await chmod(path, mode | 0o755)
  } catch {
    // Missing on this platform; fine.
  }
}

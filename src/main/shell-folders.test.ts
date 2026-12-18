import { describe, expect, it } from 'vitest'
import { folderForShell, ShellFolders } from './shell-folders'

const notGit = () => Promise.reject(new Error('not a git repository'))

describe('folderForShell', () => {
  it('shows the git repository a shell is in, from its top folder', async () => {
    const git = (args: string[], cwd: string) => {
      expect(args).toEqual(['rev-parse', '--show-toplevel'])
      expect(cwd).toBe('/home/ana/code/aurora-api/src/routes')
      return Promise.resolve('/home/ana/code/aurora-api\n')
    }
    await expect(
      folderForShell('/home/ana/code/aurora-api/src/routes', '/home/ana', git)
    ).resolves.toBe('/home/ana/code/aurora-api')
  })

  it('shows a plain folder as it is', async () => {
    await expect(folderForShell('/home/ana/notes', '/home/ana', notGit)).resolves.toBe(
      '/home/ana/notes'
    )
  })

  it('shows nothing for home, the folders above it or the disk root', async () => {
    await expect(folderForShell('/home/ana', '/home/ana', notGit)).resolves.toBeNull()
    await expect(folderForShell('/home', '/home/ana', notGit)).resolves.toBeNull()
    await expect(folderForShell('/', '/home/ana', notGit)).resolves.toBeNull()
    // A home folder kept in git (dotfiles) still shows nothing.
    const homeRepo = () => Promise.resolve('/home/ana\n')
    await expect(folderForShell('/home/ana/.config', '/home/ana', homeRepo)).resolves.toBeNull()
  })

  it('knows home by its real folder too, as macOS reports it', async () => {
    const homes = ['/var/folders/xy/home', '/private/var/folders/xy/home']
    await expect(folderForShell('/private/var/folders/xy/home', homes, notGit)).resolves.toBeNull()
    await expect(folderForShell('/private/var/folders/xy/home/site', homes, notGit)).resolves.toBe(
      '/private/var/folders/xy/home/site'
    )
  })

  it('allows folders outside home, such as a mounted drive', async () => {
    await expect(folderForShell('/Volumes/disk/site', '/Users/ana', notGit)).resolves.toBe(
      '/Volumes/disk/site'
    )
  })
})

describe('ShellFolders', () => {
  it('keeps one id per folder and knows its folder back', () => {
    const folders = new ShellFolders()
    const first = folders.add('/home/ana/code/aurora-api')
    expect(first).toEqual({
      id: 'shell-1',
      root: '/home/ana/code/aurora-api',
      name: 'aurora-api'
    })
    expect(folders.add('/home/ana/code/orbit-cli').id).toBe('shell-2')
    expect(folders.add('/home/ana/code/aurora-api').id).toBe('shell-1')
    expect(folders.rootOf('shell-2')).toBe('/home/ana/code/orbit-cli')
    expect(folders.rootOf('shell-9')).toBeUndefined()
  })
})

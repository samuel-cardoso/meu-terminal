import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isZsh, writeZshIntegration, ZSH_FILES, zshIntegrationEnv } from '.'

describe('zsh integration', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'zsh-integration-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('knows zsh by its file name', () => {
    expect(isZsh('/bin/zsh')).toBe(true)
    expect(isZsh('/opt/homebrew/bin/zsh')).toBe(true)
    expect(isZsh('/bin/bash')).toBe(false)
    expect(isZsh('/usr/local/bin/fish')).toBe(false)
  })

  it('writes the startup files, and only rewrites one that changed', async () => {
    const target = join(dir, 'zsh')
    await writeZshIntegration(target)
    for (const [name, text] of Object.entries(ZSH_FILES)) {
      expect(await readFile(join(target, name), 'utf8')).toBe(text)
    }
    expect(Object.keys(ZSH_FILES).sort()).toEqual(
      ['.zprofile', '.zshenv', '.zshrc', 'meu-terminal.zsh'].sort()
    )
    const before = (await stat(join(target, '.zshrc'))).mtimeMs
    await writeFile(join(target, '.zshenv'), 'changed by hand')
    await new Promise((resolve) => setTimeout(resolve, 20))
    await writeZshIntegration(target)
    expect(await readFile(join(target, '.zshenv'), 'utf8')).toBe(ZSH_FILES['.zshenv'])
    expect((await stat(join(target, '.zshrc'))).mtimeMs).toBe(before)
  })

  it('loads the files ahead of the user’s own, remembering where those are', () => {
    const env = zshIntegrationEnv(
      { HOME: '/Users/dev', PATH: '/usr/bin' },
      { dir: '/data/zsh', suggestions: true }
    )
    expect(env).toEqual({
      HOME: '/Users/dev',
      PATH: '/usr/bin',
      ZDOTDIR: '/data/zsh',
      MEU_TERMINAL_USER_ZDOTDIR: '/Users/dev',
      MEU_TERMINAL_ZDOTDIR_UNSET: '1',
      MEU_TERMINAL_SUGGEST: '1'
    })
  })

  it('keeps a ZDOTDIR the user set, and passes suggestions off', () => {
    const env = zshIntegrationEnv(
      { HOME: '/Users/dev', ZDOTDIR: '/Users/dev/.config/zsh', MEU_TERMINAL_ZDOTDIR_UNSET: '1' },
      { dir: '/data/zsh', suggestions: false }
    )
    expect(env.ZDOTDIR).toBe('/data/zsh')
    expect(env.MEU_TERMINAL_USER_ZDOTDIR).toBe('/Users/dev/.config/zsh')
    expect(env.MEU_TERMINAL_SUGGEST).toBe('0')
    expect(env).not.toHaveProperty('MEU_TERMINAL_ZDOTDIR_UNSET')
  })
})

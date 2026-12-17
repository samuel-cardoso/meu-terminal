import { describe, expect, it } from 'vitest'
import { baseName, extensionOf } from './files'

describe('file names', () => {
  it('takes the name after the last slash', () => {
    expect(baseName('src/lib/util.ts')).toBe('util.ts')
    expect(baseName('README.md')).toBe('README.md')
  })

  it('finds the extension, treating dotfiles and env files by name', () => {
    expect(extensionOf('src/App.TSX')).toBe('tsx')
    expect(extensionOf('Makefile')).toBe('')
    expect(extensionOf('.gitignore')).toBe('gitignore')
    expect(extensionOf('.env')).toBe('env')
    expect(extensionOf('config/.env.example')).toBe('env')
    expect(extensionOf('archive.tar.gz')).toBe('gz')
  })
})

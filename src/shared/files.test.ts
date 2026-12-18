import { describe, expect, it } from 'vitest'
import { baseName, EDITABLE_FILE_LIMIT, extensionOf, isFileText, isProjectFilePath } from './files'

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

describe('isProjectFilePath', () => {
  it('takes relative paths inside the folder', () => {
    expect(isProjectFilePath('src/index.ts')).toBe(true)
    expect(isProjectFilePath('.env.example')).toBe(true)
    expect(isProjectFilePath('docs/a b/ç.md')).toBe(true)
  })

  it('refuses anything that could leave the folder or confuse it', () => {
    for (const value of [
      '',
      '/etc/passwd',
      '../secret',
      'src/../../x',
      'src/./a',
      'src//a',
      'src/',
      'a\\b',
      'a\0b',
      'x'.repeat(5000),
      42,
      null
    ]) {
      expect(isProjectFilePath(value)).toBe(false)
    }
  })
})

describe('isFileText', () => {
  it('takes strings up to the editor limit', () => {
    expect(isFileText('hello')).toBe(true)
    expect(isFileText('')).toBe(true)
    expect(isFileText('x'.repeat(EDITABLE_FILE_LIMIT + 1))).toBe(false)
    expect(isFileText(undefined)).toBe(false)
  })
})

import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EDITABLE_FILE_LIMIT } from '@shared/files'
import {
  decodeText,
  isInside,
  readOriginal,
  readProjectFile,
  resolveProjectFile,
  writeProjectFile
} from './file-access'

let base: string
let root: string

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'meu-terminal-files-'))
  root = join(base, 'aurora-api')
  await mkdir(join(root, 'src'), { recursive: true })
  await writeFile(join(root, 'src', 'index.ts'), 'export const answer = 42\n')
  await writeFile(join(base, 'outside.txt'), 'not yours')
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('isInside', () => {
  it('knows the folder and what is under it', () => {
    expect(isInside('/a/b', '/a/b')).toBe(true)
    expect(isInside('/a/b', '/a/b/c/d')).toBe(true)
    expect(isInside('/a/b', '/a/bc')).toBe(false)
    expect(isInside('/a/b', '/a')).toBe(false)
    expect(isInside('/a/b', '/a/b/../c')).toBe(false)
  })
})

describe('resolveProjectFile', () => {
  it('finds files in the folder', async () => {
    expect(await resolveProjectFile(root, 'src/index.ts')).toMatch(/src[/\\]index\.ts$/)
  })

  it('refuses missing files and links that lead out of the folder', async () => {
    await symlink(join(base, 'outside.txt'), join(root, 'escape.txt'))
    expect(await resolveProjectFile(root, 'nope.ts')).toBeNull()
    expect(await resolveProjectFile(root, 'escape.txt')).toBeNull()
  })

  it('follows links that stay inside', async () => {
    await symlink(join(root, 'src', 'index.ts'), join(root, 'alias.ts'))
    expect(await resolveProjectFile(root, 'alias.ts')).toMatch(/src[/\\]index\.ts$/)
  })
})

describe('decodeText', () => {
  it('reads UTF-8 and turns down binary data', () => {
    expect(decodeText(new TextEncoder().encode('olá'))).toBe('olá')
    expect(decodeText(new Uint8Array([104, 0, 105]))).toBeNull()
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x41]))).toBeNull()
  })
})

describe('readProjectFile', () => {
  it('reads text with its modification time', async () => {
    const file = await readProjectFile(root, 'src/index.ts')
    expect(file).toEqual({
      kind: 'text',
      content: 'export const answer = 42\n',
      mtimeMs: expect.any(Number) as number
    })
  })

  it('says when a file is binary, too large, missing or a folder', async () => {
    await writeFile(join(root, 'logo.png'), new Uint8Array([137, 80, 78, 71, 0, 1]))
    await writeFile(join(root, 'big.log'), Buffer.alloc(EDITABLE_FILE_LIMIT + 1, 97))
    expect(await readProjectFile(root, 'logo.png')).toEqual({ kind: 'binary' })
    expect(await readProjectFile(root, 'big.log')).toEqual({
      kind: 'tooLarge',
      size: EDITABLE_FILE_LIMIT + 1
    })
    expect(await readProjectFile(root, 'gone.ts')).toEqual({ kind: 'missing' })
    expect(await readProjectFile(root, 'src')).toEqual({ kind: 'missing' })
  })
})

describe('writeProjectFile', () => {
  it('saves over the file when nobody else changed it', async () => {
    const read = await readProjectFile(root, 'src/index.ts')
    if (read.kind !== 'text') throw new Error('expected text')
    const result = await writeProjectFile(
      root,
      'src/index.ts',
      'export const answer = 43\n',
      read.mtimeMs
    )
    expect(result.ok).toBe(true)
    expect(await readFile(join(root, 'src', 'index.ts'), 'utf8')).toBe('export const answer = 43\n')
  })

  it('writes nothing when the file changed since it was read', async () => {
    const read = await readProjectFile(root, 'src/index.ts')
    if (read.kind !== 'text') throw new Error('expected text')
    const later = new Date(Date.now() + 5000)
    await utimes(join(root, 'src', 'index.ts'), later, later)
    expect(await writeProjectFile(root, 'src/index.ts', 'mine', read.mtimeMs)).toEqual({
      ok: false,
      reason: 'changed'
    })
    expect(await readFile(join(root, 'src', 'index.ts'), 'utf8')).toBe('export const answer = 42\n')
  })

  it('never creates files or writes outside the folder', async () => {
    await symlink(join(base, 'outside.txt'), join(root, 'escape.txt'))
    expect(await writeProjectFile(root, 'new.ts', 'x', 0)).toEqual({ ok: false, reason: 'missing' })
    expect(await writeProjectFile(root, 'escape.txt', 'x', 0)).toEqual({
      ok: false,
      reason: 'missing'
    })
    expect(await readFile(join(base, 'outside.txt'), 'utf8')).toBe('not yours')
  })
})

describe('readOriginal', () => {
  const git = (...args: string[]): void => {
    execFileSync('git', args, { cwd: base, stdio: 'ignore' })
  }

  it('reads the committed version relative to a folder inside the repository', async () => {
    git('init', '-q')
    git('config', 'user.email', 'dev@example.com')
    git('config', 'user.name', 'Dev')
    git('config', 'commit.gpgsign', 'false')
    git('add', '.')
    git('commit', '-q', '-m', 'first')
    await writeFile(join(root, 'src', 'index.ts'), 'changed\n')
    await writeFile(join(root, 'src', 'new.ts'), 'new\n')
    expect(await readOriginal(root, 'src/index.ts')).toBe('export const answer = 42\n')
    expect(await readOriginal(root, 'src/new.ts')).toBeNull()
  })

  it('is null outside git and for binary files', async () => {
    expect(await readOriginal(root, 'src/index.ts')).toBeNull()
    expect(
      await readOriginal(root, 'logo.png', () => Promise.resolve(new Uint8Array([0, 1, 2])))
    ).toBeNull()
  })
})

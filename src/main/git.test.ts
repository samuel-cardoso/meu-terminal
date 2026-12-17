import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  countLines,
  listFolder,
  parseNumstat,
  parseStatus,
  readProjectFiles,
  splitNul
} from './git'

describe('splitNul', () => {
  it('drops the empty tail', () => {
    expect(splitNul('a\0b c\0')).toEqual(['a', 'b c'])
    expect(splitNul('')).toEqual([])
  })
})

describe('parseStatus', () => {
  it('maps git codes to modified, added and deleted', () => {
    const output = [
      ' M src/app.ts',
      'M  README.md',
      '?? notes.md',
      'A  src/new.ts',
      ' D old.ts',
      'AM both.ts',
      'UU conflict.ts',
      ''
    ]
    expect(Object.fromEntries(parseStatus(output.join('\0')))).toEqual({
      'src/app.ts': 'modified',
      'README.md': 'modified',
      'notes.md': 'added',
      'src/new.ts': 'added',
      'old.ts': 'deleted',
      'both.ts': 'added',
      'conflict.ts': 'modified'
    })
  })

  it('reads a rename as a new file plus a deleted one', () => {
    const output = 'R  src/next.ts\0src/prev.ts\0 M a.ts\0'
    expect(Object.fromEntries(parseStatus(output))).toEqual({
      'src/next.ts': 'added',
      'src/prev.ts': 'deleted',
      'a.ts': 'modified'
    })
  })

  it('keeps only paths inside the project folder and strips its prefix', () => {
    const output = ' M web/src/app.ts\0 M api/main.go\0?? web/notes.md\0'
    expect(Object.fromEntries(parseStatus(output, 'web/'))).toEqual({
      'src/app.ts': 'modified',
      'notes.md': 'added'
    })
  })
})

describe('parseNumstat', () => {
  it('reads counts, binary files and renames', () => {
    const output = [
      '3\t1\tsrc/app.ts',
      '-\t-\tlogo.png',
      '2\t0\t',
      'src/prev.ts',
      'src/next.ts',
      ''
    ].join('\0')
    expect(Object.fromEntries(parseNumstat(output))).toEqual({
      'src/app.ts': { added: 3, removed: 1 },
      'logo.png': { added: null, removed: null },
      'src/next.ts': { added: 2, removed: 0 }
    })
  })
})

describe('files on disk', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'meu-terminal-git-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('counts lines in text files and skips binary ones', async () => {
    await writeFile(join(root, 'a.txt'), 'one\ntwo\nthree')
    await writeFile(join(root, 'b.txt'), 'one\ntwo\n')
    await writeFile(join(root, 'c.bin'), Buffer.from([1, 0, 2]))
    expect(await countLines(join(root, 'a.txt'))).toBe(3)
    expect(await countLines(join(root, 'b.txt'))).toBe(2)
    expect(await countLines(join(root, 'c.bin'))).toBeNull()
    expect(await countLines(join(root, 'missing.txt'))).toBeNull()
  })

  it('lists a plain folder without dependency folders, up to a limit', async () => {
    await mkdir(join(root, 'src/lib'), { recursive: true })
    await mkdir(join(root, 'node_modules/pkg'), { recursive: true })
    await writeFile(join(root, 'src/lib/util.ts'), '')
    await writeFile(join(root, 'src/index.ts'), '')
    await writeFile(join(root, 'node_modules/pkg/index.js'), '')
    await writeFile(join(root, 'package.json'), '{}')
    expect(await listFolder(root)).toEqual({
      files: ['package.json', 'src/index.ts', 'src/lib/util.ts'],
      truncated: false
    })
    expect((await listFolder(root, 2)).truncated).toBe(true)
  })

  it('reads a plain folder as not a git repository', async () => {
    await writeFile(join(root, 'readme.md'), 'hi\n')
    const snapshot = await readProjectFiles('p-demo', root)
    expect(snapshot).toMatchObject({ git: false, branch: null, files: ['readme.md'], changes: [] })
  })

  it('matches git status in a real repository', async () => {
    const git = (...args: string[]): string =>
      execFileSync('git', args, {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, LC_ALL: 'C' }
      })
    git('init', '-q', '-b', 'main')
    git('config', 'user.email', 'dev@example.com')
    git('config', 'user.name', 'Example Dev')
    git('config', 'commit.gpgsign', 'false')
    await mkdir(join(root, 'src'))
    await writeFile(join(root, '.gitignore'), 'dist/\n')
    await writeFile(join(root, 'src/app.ts'), 'a\nb\nc\n')
    await writeFile(join(root, 'src/old.ts'), 'old\n')
    await writeFile(join(root, 'gone.ts'), 'bye\n')
    git('add', '.')
    git('commit', '-q', '-m', 'init')

    await writeFile(join(root, 'src/app.ts'), 'a\nB\nc\nd\n')
    await writeFile(join(root, 'src/new.ts'), 'x\ny\n')
    await unlink(join(root, 'src/old.ts'))
    git('rm', '-q', 'gone.ts')
    await mkdir(join(root, 'dist'))
    await writeFile(join(root, 'dist/bundle.js'), 'ignored')

    const snapshot = await readProjectFiles('p-demo', root)
    expect(snapshot.git).toBe(true)
    expect(snapshot.branch).toBe('main')
    expect(snapshot.files).toEqual([
      '.gitignore',
      'gone.ts',
      'src/app.ts',
      'src/new.ts',
      'src/old.ts'
    ])
    expect(snapshot.changes).toEqual([
      { path: 'gone.ts', kind: 'deleted', added: 0, removed: 1 },
      { path: 'src/app.ts', kind: 'modified', added: 2, removed: 1 },
      { path: 'src/new.ts', kind: 'added', added: 2, removed: 0 },
      { path: 'src/old.ts', kind: 'deleted', added: 0, removed: 1 }
    ])

    // Opening a sub-folder of the repository shows paths relative to it.
    const inner = await readProjectFiles('p-demo', join(root, 'src'))
    expect(inner.files).toEqual(['app.ts', 'new.ts', 'old.ts'])
    expect(inner.changes.map((change) => change.path)).toEqual(['app.ts', 'new.ts', 'old.ts'])
  })
})

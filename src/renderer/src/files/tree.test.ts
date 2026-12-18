import { describe, expect, it } from 'vitest'
import type { FileChange } from '@shared/files'
import { buildTree, folderPaths, visibleRows } from './tree'

const files = [
  'README.md',
  'package.json',
  'src/app.tsx',
  'src/components/Button.tsx',
  'src/components/Card.tsx',
  'src/file10.ts',
  'src/file2.ts',
  'docs/guide.md'
]
const changes: FileChange[] = [
  { path: 'src/app.tsx', kind: 'modified', added: 3, removed: 1 },
  { path: 'src/components/Card.tsx', kind: 'added', added: 20, removed: 0 }
]

const names = (rows: { name: string; level: number }[]): string[] =>
  rows.map((row) => `${'  '.repeat(row.level - 1)}${row.name}`)

describe('buildTree', () => {
  it('puts folders first, sorts naturally and counts changes per folder', () => {
    const root = buildTree(files, changes)
    expect(root.children.map((node) => node.name)).toEqual([
      'docs',
      'src',
      'package.json',
      'README.md'
    ])
    const src = root.children[1]
    expect(src?.kind === 'folder' && src.changes).toBe(2)
    expect(src?.kind === 'folder' && src.children.map((node) => node.name)).toEqual([
      'components',
      'app.tsx',
      'file2.ts',
      'file10.ts'
    ])
    expect(root.changes).toBe(2)
    expect(folderPaths(root)).toEqual(['docs', 'src', 'src/components'])
  })
})

describe('visibleRows', () => {
  const root = buildTree(files, changes)

  it('shows only open folders', () => {
    const rows = visibleRows(root, { expanded: new Set(['src']), mode: 'all', query: '' })
    expect(names(rows)).toEqual([
      'docs',
      'src',
      '  components',
      '  app.tsx',
      '  file2.ts',
      '  file10.ts',
      'package.json',
      'README.md'
    ])
    expect(rows[1]).toMatchObject({ open: true, changes: 2, position: 2, siblings: 4, parent: '' })
    expect(rows[3]).toMatchObject({ level: 2, parent: 'src', change: changes[0] })
  })

  it('shows changed files inside open folders when filtering', () => {
    const rows = visibleRows(root, { expanded: new Set(), mode: 'changed', query: '' })
    expect(names(rows)).toEqual(['src', '  components', '    Card.tsx', '  app.tsx'])
    expect(rows.every((row) => row.kind === 'file' || row.open)).toBe(true)
  })

  it('searches file names, or paths when the search has a slash', () => {
    expect(names(visibleRows(root, { expanded: new Set(), mode: 'all', query: 'CARD' }))).toEqual([
      'src',
      '  components',
      '    Card.tsx'
    ])
    expect(names(visibleRows(root, { expanded: new Set(), mode: 'all', query: 'docs/' }))).toEqual([
      'docs',
      '  guide.md'
    ])
    expect(visibleRows(root, { expanded: new Set(), mode: 'changed', query: 'readme' })).toEqual([])
  })
})

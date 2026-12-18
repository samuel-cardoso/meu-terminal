import { describe, expect, it } from 'vitest'
import type { FilesSnapshot } from '@shared/files'
import { createFilesStore, DEFAULT_FILES_VIEW, viewOfFiles } from './files'

const snapshot: FilesSnapshot = {
  projectId: 'p-aurora',
  files: ['a.ts'],
  changes: [],
  branch: 'main',
  git: true,
  truncated: false
}

describe('files store', () => {
  it('keeps each project panel set up on its own', () => {
    const store = createFilesStore()
    const s = store.getState()
    s.toggleFolder('p-aurora', 'src')
    s.toggleFolder('p-aurora', 'src/lib')
    s.toggleFolder('p-aurora', 'src')
    s.setFolderOpen('p-aurora', 'docs', true)
    s.setFolderOpen('p-aurora', 'docs', true)
    s.toggleChangedOnly('p-aurora')
    s.setQuery('p-aurora', 'app')
    s.select('p-aurora', 'src/app.ts')
    expect(viewOfFiles(store.getState(), 'p-aurora')).toEqual({
      mode: 'changed',
      query: 'app',
      expanded: ['src/lib', 'docs'],
      selected: 'src/app.ts'
    })
    expect(viewOfFiles(store.getState(), 'p-nebula')).toEqual(DEFAULT_FILES_VIEW)
    expect(viewOfFiles(store.getState(), null)).toEqual(DEFAULT_FILES_VIEW)
    store.getState().toggleChangedOnly('p-aurora')
    expect(viewOfFiles(store.getState(), 'p-aurora').mode).toBe('all')
  })

  it('stores snapshots, failures, and forgets a removed project', () => {
    const store = createFilesStore()
    store.getState().fail('p-aurora')
    expect(store.getState().failed['p-aurora']).toBe(true)
    store.getState().received(snapshot)
    expect(store.getState().failed['p-aurora']).toBe(false)
    expect(store.getState().snapshots['p-aurora']).toBe(snapshot)
    store.getState().setExpanded('p-aurora', ['src'])
    store.getState().forget('p-aurora')
    expect(store.getState()).toMatchObject({ snapshots: {}, views: {}, failed: {} })
  })

  it('reveals a file by opening the folders above it', () => {
    const store = createFilesStore()
    store.getState().setFolderOpen('p1', 'src', true)
    store.getState().reveal('p1', 'src/routes/orbits.ts')
    expect(viewOfFiles(store.getState(), 'p1')).toMatchObject({
      selected: 'src/routes/orbits.ts',
      expanded: ['src', 'src/routes']
    })
  })
})

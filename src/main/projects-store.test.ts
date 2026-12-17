import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ProjectsStore } from './projects-store'

describe('ProjectsStore', () => {
  let dir: string
  let file: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'projects-store-'))
    file = join(dir, 'projects.json')
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('starts empty when there is no file or it is broken', async () => {
    expect((await new ProjectsStore(file).load()).projects).toEqual([])
    await writeFile(file, '{ nope')
    expect((await new ProjectsStore(file).load()).projects).toEqual([])
  })

  it('saves only valid projects and reads them back', async () => {
    const store = new ProjectsStore(file)
    await store.save({
      projects: [
        { id: 'p1', name: 'aurora', path: '/code/aurora', color: 'teal', groupId: null },
        { id: 'p2', name: 'broken', path: 'not/absolute' }
      ],
      activeProjectId: 'p1'
    })
    const onDisk = JSON.parse(await readFile(file, 'utf8')) as { projects: unknown[] }
    expect(onDisk.projects).toHaveLength(1)
    const reloaded = await new ProjectsStore(file).load()
    expect(reloaded.activeProjectId).toBe('p1')
    expect(reloaded.projects[0]?.color).toBe('teal')
  })

  it('keeps the last of several quick saves', async () => {
    const store = new ProjectsStore(file)
    await Promise.all(
      ['a', 'b', 'c'].map((name) => store.save({ projects: [{ id: 'p', name, path: '/x' }] }))
    )
    const reloaded = await new ProjectsStore(file).load()
    expect(reloaded.projects[0]?.name).toBe('c')
  })

  it('tells when every pending write is on disk', async () => {
    const store = new ProjectsStore(file)
    void store.save({ projects: [], groups: [], activeProjectId: null })
    await store.whenIdle()
    expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ projects: [] })
  })
})

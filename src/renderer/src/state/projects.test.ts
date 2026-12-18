import { describe, expect, it, vi } from 'vitest'
import { EMPTY_PROJECTS } from '@shared/projects'
import {
  autoSaveProjects,
  createProjectsStore,
  matchesQuery,
  suggestColor,
  toSaved
} from './projects'

const make = () => createProjectsStore({ ...EMPTY_PROJECTS }, '/Users/ana')

const add = (store: ReturnType<typeof make>, name: string, groupId: string | null = null) => {
  const id = store.getState().addProject({ path: `/code/${name}`, name, color: 'blue', groupId })
  if (!id) throw new Error('not added')
  return id
}

describe('projects store', () => {
  it('adds projects with a clean name and rejects empty ones', () => {
    const store = make()
    add(store, '  aurora   api ')
    expect(store.getState().projects[0]?.name).toBe('aurora api')
    expect(
      store.getState().addProject({ path: '/x', name: '   ', color: 'red', groupId: null })
    ).toBeNull()
  })

  it('reuses a group with the same name and drops empty groups', () => {
    const store = make()
    const g1 = store.getState().addGroup('Nebula')
    const g2 = store.getState().addGroup('nébula')
    expect(g2).toBe(g1)
    const id = add(store, 'web', g1)
    expect(store.getState().groups).toHaveLength(1)
    store.getState().updateProject(id, { groupId: null })
    expect(store.getState().groups).toEqual([])
  })

  it('ignores a group that does not exist', () => {
    const store = make()
    const id = add(store, 'web', 'missing')
    expect(store.getState().projects.find((p) => p.id === id)?.groupId).toBeNull()
  })

  it('remembers the previous project for ⌃Tab', () => {
    const store = make()
    const a = add(store, 'a')
    const b = add(store, 'b')
    expect(store.getState().previousId).toBeUndefined()
    store.getState().select(a)
    store.getState().select(b)
    store.getState().back()
    expect(store.getState().activeId).toBe(a)
    store.getState().back()
    expect(store.getState().activeId).toBe(b)
  })

  it('falls back to the home folder when the current project is removed', () => {
    const store = make()
    const a = add(store, 'a')
    store.getState().select(a)
    store.getState().removeProject(a)
    expect(store.getState().activeId).toBeNull()
    expect(store.getState().previousId).toBeUndefined()
  })

  it('takes the home folder off the list while a project can take its place', () => {
    const store = make()
    // With no project, the home folder stays: there would be nothing to show.
    store.getState().hideHome()
    expect(store.getState().homeHidden).toBe(false)
    const a = add(store, 'a')
    const b = add(store, 'b')
    store.getState().select(b)
    store.getState().select(null)
    store.getState().hideHome()
    expect(store.getState().homeHidden).toBe(true)
    // The home folder was on screen: the first project takes its place.
    expect(store.getState().activeId).toBe(a)
    expect(store.getState().previousId).toBeUndefined()
    expect(toSaved(store.getState()).homeHidden).toBe(true)
  })

  it('shows the next project when the one on screen leaves and the home folder is hidden', () => {
    const store = make()
    const a = add(store, 'a')
    const b = add(store, 'b')
    store.getState().hideHome()
    store.getState().removeProject(a)
    expect(store.getState().activeId).toBe(b)
    expect(store.getState().homeHidden).toBe(true)
    // The last project brings the home folder back, so the list is never empty.
    store.getState().removeProject(b)
    expect(store.getState().homeHidden).toBe(false)
    expect(store.getState().activeId).toBeNull()
  })

  it('brings the home folder back when it is opened again', () => {
    const store = make()
    add(store, 'a')
    store.getState().hideHome()
    store.getState().select(null)
    expect(store.getState().homeHidden).toBe(false)
    expect(store.getState().activeId).toBeNull()
  })

  it('starts with the home folder hidden only when there is a project', () => {
    const project = { id: 'p1', name: 'a', path: '/code/a', color: 'blue' as const, groupId: null }
    const hidden = createProjectsStore(
      { ...EMPTY_PROJECTS, projects: [project], activeProjectId: 'p1', homeHidden: true },
      '/Users/ana'
    )
    expect(hidden.getState().homeHidden).toBe(true)
    const empty = createProjectsStore({ ...EMPTY_PROJECTS, homeHidden: true }, '/Users/ana')
    expect(empty.getState().homeHidden).toBe(false)
  })

  it('sets, keeps and removes the server command', () => {
    const store = make()
    const id = add(store, 'web')
    store.getState().updateProject(id, { serverCommand: '  npm run dev ' })
    expect(store.getState().projects[0]?.serverCommand).toBe('npm run dev')
    store.getState().updateProject(id, { name: 'web app' })
    expect(store.getState().projects[0]?.serverCommand).toBe('npm run dev')
    store.getState().updateProject(id, { serverCommand: 'a\nb' })
    expect(store.getState().projects[0]).not.toHaveProperty('serverCommand')
    store.getState().updateProject(id, { serverCommand: 'pnpm dev' })
    store.getState().updateProject(id, { serverCommand: null })
    expect(store.getState().projects[0]).not.toHaveProperty('serverCommand')
  })

  it('toggles a group open and closed', () => {
    const store = make()
    const g = store.getState().addGroup('Orbit')
    if (!g) throw new Error('no group')
    store.getState().toggleGroup(g)
    expect(store.getState().groups[0]?.collapsed).toBe(true)
  })
})

describe('helpers', () => {
  it('suggests the first unused color', () => {
    expect(suggestColor([])).toBe('blue')
    expect(suggestColor([{ id: 'a', name: 'a', path: '/a', color: 'blue', groupId: null }])).toBe(
      'cyan'
    )
  })

  it('matches names and paths without caring about case or accents', () => {
    const project = { name: 'Ação Web', path: '/code/acao-web' }
    expect(matchesQuery(project, 'acao')).toBe(true)
    expect(matchesQuery(project, 'CODE/')).toBe(true)
    expect(matchesQuery(project, 'api')).toBe(false)
    expect(matchesQuery(project, '  ')).toBe(true)
  })
})

describe('autoSaveProjects', () => {
  it('saves once for changes made together, and right away', async () => {
    const store = make()
    const save = vi.fn(() => Promise.resolve())
    const stop = autoSaveProjects(store, save)
    const id = add(store, 'a')
    store.getState().select(id)
    expect(save).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(save).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledWith(toSaved(store.getState()))
    stop()
    add(store, 'c')
    await Promise.resolve()
    expect(save).toHaveBeenCalledOnce()
  })

  it('ignores changes that are not saved, like the way back', async () => {
    const store = make()
    const save = vi.fn(() => Promise.resolve())
    autoSaveProjects(store, save)
    store.setState({ previousId: null })
    await Promise.resolve()
    expect(save).not.toHaveBeenCalled()
  })
})

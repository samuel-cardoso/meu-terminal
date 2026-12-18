import { describe, expect, it } from 'vitest'
import {
  cleanName,
  displayPath,
  folderName,
  isAbsoluteFolderPath,
  parseProjectsState,
  PROJECT_LIMITS
} from './projects'

describe('parseProjectsState', () => {
  it('returns an empty state for anything that is not an object', () => {
    for (const input of [undefined, null, 'x', 42, []]) {
      expect(parseProjectsState(input)).toEqual({
        version: 1,
        projects: [],
        groups: [],
        activeProjectId: null,
        homeHidden: false
      })
    }
  })

  it('keeps the home folder hidden only while there is a project to show', () => {
    const projects = [{ id: 'p1', name: 'aurora', path: '/srv/aurora' }]
    const state = parseProjectsState({ projects, activeProjectId: null, homeHidden: true })
    expect(state.homeHidden).toBe(true)
    // A project is on screen in its place.
    expect(state.activeProjectId).toBe('p1')
    expect(parseProjectsState({ projects: [], homeHidden: true }).homeHidden).toBe(false)
    expect(parseProjectsState({ projects }).homeHidden).toBe(false)
  })

  it('keeps valid projects and groups and drops the rest', () => {
    const state = parseProjectsState({
      groups: [
        { id: 'g1', name: ' Space ', collapsed: true },
        { id: 'g1', name: 'Duplicate' },
        { id: 'bad id!', name: 'Bad' },
        { id: 'g2', name: '' }
      ],
      projects: [
        {
          id: 'p1',
          name: 'aurora-api',
          path: '/home/ada/code/aurora',
          color: 'green',
          groupId: 'g1'
        },
        { id: 'p2', name: 'orbit', path: 'relative/path', color: 'green' },
        { id: 'p3', name: 'nebula', path: '/srv/nebula', color: 'mauve', groupId: 'missing' },
        { id: 'p4', name: '   ', path: '/srv/x' }
      ],
      activeProjectId: 'p3'
    })
    expect(state.groups).toEqual([{ id: 'g1', name: 'Space', collapsed: true }])
    expect(state.projects).toEqual([
      {
        id: 'p1',
        name: 'aurora-api',
        path: '/home/ada/code/aurora',
        color: 'green',
        groupId: 'g1'
      },
      { id: 'p3', name: 'nebula', path: '/srv/nebula', color: 'blue', groupId: null }
    ])
    expect(state.activeProjectId).toBe('p3')
  })

  it('forgets an active project that no longer exists', () => {
    expect(parseProjectsState({ projects: [], activeProjectId: 'p9' }).activeProjectId).toBeNull()
  })

  it('caps the number of projects', () => {
    const projects = Array.from({ length: PROJECT_LIMITS.maxProjects + 5 }, (_, i) => ({
      id: `p${String(i)}`,
      name: `p${String(i)}`,
      path: `/p/${String(i)}`
    }))
    expect(parseProjectsState({ projects }).projects).toHaveLength(PROJECT_LIMITS.maxProjects)
  })
})

describe('helpers', () => {
  it('cleans names', () => {
    expect(cleanName('  my   app ')).toBe('my app')
    expect(cleanName('')).toBeNull()
    expect(cleanName('x'.repeat(81))).toBeNull()
    expect(cleanName(3)).toBeNull()
  })

  it('accepts only absolute folder paths', () => {
    expect(isAbsoluteFolderPath('/Users/ada/code')).toBe(true)
    expect(isAbsoluteFolderPath('C:\\code')).toBe(true)
    expect(isAbsoluteFolderPath('code')).toBe(false)
    expect(isAbsoluteFolderPath('/a\0b')).toBe(false)
  })

  it('names a folder after its last part', () => {
    expect(folderName('/Users/ada/code/aurora-api/')).toBe('aurora-api')
    expect(folderName('C:\\code\\orbit')).toBe('orbit')
  })

  it('shortens the home folder to ~', () => {
    expect(displayPath('/Users/ada/code', '/Users/ada')).toBe('~/code')
    expect(displayPath('/Users/ada', '/Users/ada')).toBe('~')
    expect(displayPath('/Users/adam', '/Users/ada')).toBe('/Users/adam')
  })

  it('keeps a valid server command and drops a broken one', () => {
    const state = parseProjectsState({
      projects: [
        { id: 'a', name: 'a', path: '/code/a', color: 'teal', serverCommand: ' npm run dev ' },
        { id: 'b', name: 'b', path: '/code/b', color: 'teal', serverCommand: 'a\nb' }
      ]
    })
    expect(state.projects[0]?.serverCommand).toBe('npm run dev')
    expect(state.projects[1]).not.toHaveProperty('serverCommand')
  })
})

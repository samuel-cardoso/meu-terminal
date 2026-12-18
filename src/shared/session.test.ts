import { describe, expect, it } from 'vitest'
import { parseSavedSession, parseSession, sessionShape, type Session } from './session'

const session: Session = {
  version: 1,
  activeProjectId: 'p-aurora',
  panels: { sidebar: true, files: false },
  projects: [
    {
      id: null,
      tabs: [{ kind: 'terminal', cwd: '/Users/demo' }],
      active: 0,
      view: 'terminal',
      files: { mode: 'all', expanded: [], selected: null }
    },
    {
      id: 'p-aurora',
      tabs: [
        { kind: 'terminal', cwd: '/Users/demo/code/aurora-api/src' },
        { kind: 'file', path: 'src/app.ts', mode: 'changes' }
      ],
      active: 1,
      view: 'split',
      files: { mode: 'changed', expanded: ['src', 'src/lib'], selected: 'src/app.ts' }
    }
  ]
}

describe('parseSession', () => {
  it('keeps a valid session as it is', () => {
    expect(parseSession(JSON.parse(JSON.stringify(session)))).toEqual(session)
  })

  it('rejects other versions and shapes', () => {
    expect(parseSession(null)).toBeNull()
    expect(parseSession({ ...session, version: 2 })).toBeNull()
  })

  it('drops tabs, paths and projects it cannot trust', () => {
    const parsed = parseSession({
      ...session,
      activeProjectId: '../../etc',
      projects: [
        {
          id: null,
          // Files don't belong to the home folder.
          tabs: [
            { kind: 'file', path: 'notes.md' },
            { kind: 'terminal', cwd: 'relative/dir' }
          ],
          active: 5,
          view: 'server'
        },
        {
          id: 'p-aurora',
          tabs: [
            { kind: 'file', path: '../secret' },
            { kind: 'file', path: '/etc/passwd' },
            { kind: 'file', path: 'ok.ts', mode: 'weird' },
            { kind: 'browser' }
          ],
          active: 0,
          view: 'nope',
          files: { mode: 'x', expanded: ['src', 'src', '..', 3], selected: '/abs' }
        },
        { id: 'p-aurora', tabs: [] },
        { id: 'bad id!', tabs: [] }
      ]
    })
    expect(parsed).toEqual({
      version: 1,
      activeProjectId: null,
      panels: { sidebar: true, files: false },
      projects: [
        {
          id: null,
          tabs: [{ kind: 'terminal', cwd: null }],
          active: 0,
          view: 'terminal',
          files: { mode: 'all', expanded: [], selected: null }
        },
        {
          id: 'p-aurora',
          tabs: [{ kind: 'file', path: 'ok.ts', mode: 'code' }],
          active: 0,
          view: 'terminal',
          files: { mode: 'all', expanded: ['src'], selected: null }
        }
      ]
    })
  })
})

describe('parseSavedSession', () => {
  it('defaults to restoring, with nothing saved yet', () => {
    expect(parseSavedSession(undefined)).toEqual({ restore: true, savedAt: null, session: null })
  })

  it('reads the saved session and the choice to open with it', () => {
    expect(parseSavedSession({ restore: false, savedAt: 1_700_000_000_000, session })).toEqual({
      restore: false,
      savedAt: 1_700_000_000_000,
      session
    })
  })
})

describe('sessionShape', () => {
  it('ignores where shells are, but not anything else', () => {
    const moved: Session = {
      ...session,
      projects: session.projects.map((project) => ({
        ...project,
        tabs: project.tabs.map((tab) =>
          tab.kind === 'terminal' ? { ...tab, cwd: '/somewhere/else' } : tab
        )
      }))
    }
    expect(sessionShape(moved)).toBe(sessionShape(session))
    expect(sessionShape({ ...session, panels: { sidebar: false, files: false } })).not.toBe(
      sessionShape(session)
    )
  })
})

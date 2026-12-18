import { describe, expect, it, vi } from 'vitest'
import { sessionShape } from '@shared/session'
import { createCodeStore } from './code'
import { createFilesStore } from './files'
import { createServersStore } from './servers'
import { applySession, captureSession, withShellFolders, type SessionSources } from './session'
import { createTerminalsStore } from './terminals'

function stores() {
  return {
    terminals: createTerminalsStore(),
    servers: createServersStore(),
    files: createFilesStore(),
    code: createCodeStore()
  }
}

type Stores = ReturnType<typeof stores>

const targets = (s: Stores) => ({
  terminals: s.terminals.getState(),
  servers: s.servers.getState(),
  files: s.files.getState(),
  code: s.code.getState()
})

const sources = (
  s: Stores,
  extra: Partial<Pick<SessionSources, 'activeProjectId' | 'panels'>> = {}
): SessionSources => ({
  terminals: s.terminals.getState(),
  servers: s.servers.getState(),
  files: s.files.getState(),
  code: s.code.getState(),
  activeProjectId: extra.activeProjectId ?? 'p-aurora',
  projectIds: ['p-aurora', 'p-nebula', 'p-orbit'],
  panels: extra.panels ?? { sidebar: true, files: true }
})

/** Two projects with tabs, a view and an open folder or two. */
function arrange(s: Stores): void {
  s.terminals.getState().showProject(null)
  s.terminals.getState().showProject('p-aurora')
  s.terminals.getState().newTab()
  const file = s.terminals.getState().openFile('src/app.ts')
  s.code.getState().setMode(file, 'changes')
  s.terminals.getState().selectIndex(2)
  s.servers.getState().setView('p-aurora', 'split')
  s.files.getState().reveal('p-aurora', 'src/lib/util.ts')
  s.files.getState().setMode('p-aurora', 'changed')
}

describe('captureSession', () => {
  it('records each project’s tabs, view and file panel', () => {
    const s = stores()
    arrange(s)
    const session = captureSession(sources(s))
    expect(session.projects).toEqual([
      {
        id: null,
        tabs: [{ kind: 'terminal', cwd: null }],
        active: 0,
        view: 'terminal',
        files: { mode: 'all', expanded: [], selected: null }
      },
      {
        id: 'p-aurora',
        tabs: [
          { kind: 'terminal', cwd: null },
          { kind: 'terminal', cwd: null },
          { kind: 'file', path: 'src/app.ts', mode: 'changes' }
        ],
        active: 1,
        view: 'split',
        files: { mode: 'changed', expanded: ['src', 'src/lib'], selected: 'src/lib/util.ts' }
      }
    ])
    expect(session.activeProjectId).toBe('p-aurora')
  })
})

describe('applySession', () => {
  it('brings a captured session back the same, so nothing reads as changed', () => {
    const before = stores()
    arrange(before)
    const saved = captureSession(sources(before))

    const after = stores()
    applySession(saved, targets(after), ['p-aurora', 'p-nebula', 'p-orbit'])
    // The app then shows the active project, which must not add a tab.
    after.terminals.getState().showProject('p-aurora')
    expect(sessionShape(captureSession(sources(after)))).toBe(sessionShape(saved))
    expect(after.terminals.getState().tabs.map((tab) => tab.title)).toEqual([
      'shell',
      'shell',
      'shell',
      'app.ts'
    ])
  })

  it('starts shells where they were and skips projects that left the list', () => {
    const s = stores()
    applySession(
      {
        version: 1,
        activeProjectId: null,
        panels: { sidebar: true, files: true },
        projects: [
          {
            id: 'p-gone',
            tabs: [{ kind: 'terminal', cwd: null }],
            active: 0,
            view: 'server',
            files: { mode: 'all', expanded: [], selected: null }
          },
          {
            id: 'p-orbit',
            tabs: [{ kind: 'terminal', cwd: '/Users/demo/code/orbit-cli/src' }],
            active: 0,
            view: 'terminal',
            files: { mode: 'all', expanded: [], selected: null }
          }
        ]
      },
      targets(s),
      ['p-orbit']
    )
    expect(s.terminals.getState().tabs).toMatchObject([
      { projectId: 'p-orbit', cwd: '/Users/demo/code/orbit-cli/src' }
    ])
    expect(s.servers.getState().views['p-gone']).toBeUndefined()
  })
})

describe('withShellFolders', () => {
  it('asks where each running shell is', async () => {
    const s = stores()
    s.terminals.getState().showProject('p-aurora')
    const [first] = s.terminals.getState().tabs
    if (!first) throw new Error('no tab')
    s.terminals.getState().setPty(first.key, 'pty-7')
    s.terminals.getState().newTab()
    const cwdOf = vi.fn((ptyId: string) =>
      Promise.resolve(ptyId === 'pty-7' ? '/Users/demo/code/aurora-api/docs' : null)
    )
    const session = await withShellFolders(
      captureSession(sources(s)),
      s.terminals.getState(),
      cwdOf
    )
    expect(session.projects[0]?.tabs).toEqual([
      { kind: 'terminal', cwd: '/Users/demo/code/aurora-api/docs' },
      { kind: 'terminal', cwd: null }
    ])
    expect(cwdOf).toHaveBeenCalledTimes(1)
  })
})

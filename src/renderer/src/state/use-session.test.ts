import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_PROJECTS } from '@shared/projects'
import { EMPTY_SAVED_SESSION, type Session } from '@shared/session'
import { DEFAULT_SETTINGS } from '@shared/settings'
import { createCodeStore } from './code'
import { createFilesStore } from './files'
import { createProjectsStore } from './projects'
import { createServersStore } from './servers'
import { createSettingsStore } from './settings'
import { createTerminalsStore } from './terminals'
import { autoSaveSession, captureFrom, type SessionStores } from './use-session'

function stores(): SessionStores {
  const terminals = createTerminalsStore()
  terminals.getState().showProject(null)
  return {
    terminals,
    servers: createServersStore(),
    files: createFilesStore(),
    code: createCodeStore(),
    settings: createSettingsStore({ ...DEFAULT_SETTINGS }),
    projects: createProjectsStore({ ...EMPTY_PROJECTS }, '/Users/ana')
  }
}

describe('autoSaveSession', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('saves a moment after a change, once for a burst of changes', async () => {
    const s = stores()
    const save = vi.fn<(session: Session) => Promise<void>>(() => Promise.resolve())
    const auto = autoSaveSession(s, {
      initial: EMPTY_SAVED_SESSION,
      save,
      cwdOf: () => Promise.resolve('/Users/ana/code'),
      delayMs: 1000
    })
    s.terminals.getState().newTab()
    s.terminals.getState().newTab()
    await vi.advanceTimersByTimeAsync(999)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(save).toHaveBeenCalledOnce()
    const [saved] = save.mock.calls[0] ?? []
    expect(saved?.projects[0]?.tabs).toHaveLength(3)
    auto.stop()
  })

  it('leaves alone what matches the saved session, like the one just opened', async () => {
    const s = stores()
    const save = vi.fn(() => Promise.resolve())
    const auto = autoSaveSession(s, {
      initial: { savedAt: 1, session: captureFrom(s) },
      save,
      cwdOf: () => Promise.resolve(null)
    })
    // A theme change isn't part of the session.
    s.settings.setState((state) => ({ settings: { ...state.settings, theme: 'light' } }))
    // Changed and changed back before the save: nothing to write.
    const key = s.terminals.getState().newTab()
    s.terminals.getState().closeTab(key)
    await vi.runAllTimersAsync()
    expect(save).not.toHaveBeenCalled()
    auto.stop()
  })

  it('saves at once on flush, with where each shell is now', async () => {
    const s = stores()
    const tab = s.terminals.getState().tabs[0]
    if (tab) s.terminals.getState().setPty(tab.key, 'pty-1')
    const save = vi.fn<(session: Session) => Promise<void>>(() => Promise.resolve())
    const auto = autoSaveSession(s, {
      initial: { savedAt: 1, session: captureFrom(s) },
      save,
      cwdOf: (ptyId) => Promise.resolve(ptyId === 'pty-1' ? '/Users/ana/code/src' : null)
    })
    await auto.flush()
    expect(save).toHaveBeenCalledOnce()
    expect(save.mock.calls[0]?.[0].projects[0]?.tabs).toEqual([
      { kind: 'terminal', cwd: '/Users/ana/code/src' }
    ])
    auto.stop()
  })

  it("keeps a shell's last known folder once it can't be read", async () => {
    const s = stores()
    const tab = s.terminals.getState().tabs[0]
    if (tab) s.terminals.getState().setPty(tab.key, 'pty-1')
    const save = vi.fn<(session: Session) => Promise<void>>(() => Promise.resolve())
    let cwd: string | null = '/Users/ana/code'
    const auto = autoSaveSession(s, {
      initial: EMPTY_SAVED_SESSION,
      save,
      cwdOf: () => Promise.resolve(cwd)
    })
    await auto.flush()
    cwd = null
    await auto.flush()
    expect(save.mock.calls[1]?.[0].projects[0]?.tabs).toEqual([
      { kind: 'terminal', cwd: '/Users/ana/code' }
    ])
    auto.stop()
  })

  it('keeps going after a failed save and stops listening when stopped', async () => {
    const s = stores()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const save = vi.fn<(session: Session) => Promise<void>>(() =>
      Promise.reject(new Error('disk full'))
    )
    const auto = autoSaveSession(s, {
      initial: EMPTY_SAVED_SESSION,
      save,
      cwdOf: () => Promise.resolve(null)
    })
    s.terminals.getState().newTab()
    await vi.runAllTimersAsync()
    expect(save).toHaveBeenCalledOnce()
    expect(error).toHaveBeenCalled()
    // Not saved, so it tries again on the next change.
    s.terminals.getState().newTab()
    await vi.runAllTimersAsync()
    expect(save).toHaveBeenCalledTimes(2)
    auto.stop()
    s.terminals.getState().newTab()
    await vi.runAllTimersAsync()
    expect(save).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })
})

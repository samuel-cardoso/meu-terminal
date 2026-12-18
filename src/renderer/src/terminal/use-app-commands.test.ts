import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_PROJECTS } from '@shared/projects'
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings'
import { createCodeStore, viewOfCode } from '@renderer/state/code'
import { createFilesStore, viewOfFiles } from '@renderer/state/files'
import { createProjectsStore } from '@renderer/state/projects'
import { createServersStore, viewOf } from '@renderer/state/servers'
import { createSettingsStore } from '@renderer/state/settings'
import { activeKeyOf, createTerminalsStore } from '@renderer/state/terminals'
import { installFakeApi } from '@renderer/test/fake-api'
import { runAppCommand, type CommandContext } from './use-app-commands'

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

function context(settings: Partial<Settings> = {}): CommandContext {
  return {
    terminals: createTerminalsStore(),
    settings: createSettingsStore({ ...DEFAULT_SETTINGS, ...settings }),
    projects: createProjectsStore({ ...EMPTY_PROJECTS }, '/Users/ana'),
    servers: createServersStore(),
    files: createFilesStore(),
    code: createCodeStore(),
    startServer: vi.fn(),
    addProject: vi.fn(),
    openPalette: vi.fn(),
    openSettings: vi.fn()
  }
}

describe('runAppCommand', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('opens, switches and closes tabs', () => {
    const ctx = context()
    runAppCommand('tabs.new', ctx)
    runAppCommand('tabs.new', ctx)
    const [first] = ctx.terminals.getState().tabs
    runAppCommand('tabs.select.1', ctx)
    expect(activeKeyOf(ctx.terminals.getState())).toBe(first?.key)
    runAppCommand('tabs.close', ctx)
    expect(ctx.terminals.getState().tabs).toHaveLength(1)
  })

  it('changes the text size within its limits', async () => {
    const ctx = context({ terminalFontSize: 21 })
    runAppCommand('font.increase', ctx)
    await Promise.resolve()
    runAppCommand('font.increase', ctx)
    await tick()
    expect(ctx.settings.getState().settings.terminalFontSize).toBe(22)
    runAppCommand('font.reset', ctx)
    await tick()
    expect(ctx.settings.getState().settings.terminalFontSize).toBe(16)
  })

  it('toggles the theme and the project list', async () => {
    const ctx = context()
    runAppCommand('theme.toggle', ctx)
    await tick()
    expect(ctx.settings.getState().settings.theme).toBe('light')
    runAppCommand('sidebar.toggle', ctx)
    await tick()
    expect(ctx.settings.getState().settings.sidebarOpen).toBe(false)
  })

  it('hands project commands to the app', () => {
    const ctx = context()
    runAppCommand('projects.add', ctx)
    runAppCommand('palette.open', ctx)
    runAppCommand('settings.open', ctx)
    expect(ctx.addProject).toHaveBeenCalledOnce()
    expect(ctx.openPalette).toHaveBeenCalledOnce()
    expect(ctx.openSettings).toHaveBeenCalledOnce()
  })

  it('goes back to the previous project with ⌃Tab', () => {
    const ctx = context()
    const id = ctx.projects.getState().addProject({
      path: '/code/aurora',
      name: 'aurora',
      color: 'teal',
      groupId: null
    })
    if (!id) throw new Error('Project not added')
    ctx.projects.getState().select(id)
    runAppCommand('projects.previous', ctx)
    expect(ctx.projects.getState().activeId).toBeNull()
    runAppCommand('projects.previous', ctx)
    expect(ctx.projects.getState().activeId).toBe(id)
  })

  it('ignores server and view commands in the home folder', () => {
    const ctx = context()
    runAppCommand('server.startStop', ctx)
    runAppCommand('view.split', ctx)
    expect(ctx.startServer).not.toHaveBeenCalled()
    expect(ctx.servers.getState().views).toEqual({})
  })

  it('shows and hides the file panel and its changed-only filter', async () => {
    const ctx = context({ filesOpen: false })
    runAppCommand('files.toggleChanged', ctx)
    expect(ctx.files.getState().views).toEqual({})
    const id = ctx.projects.getState().addProject({
      path: '/code/aurora',
      name: 'aurora',
      color: 'teal',
      groupId: null
    })
    if (!id) throw new Error('Project not added')
    ctx.projects.getState().select(id)

    // Closed panel: ⌘⇧E opens it straight on the changed files.
    runAppCommand('files.toggleChanged', ctx)
    await tick()
    expect(ctx.settings.getState().settings.filesOpen).toBe(true)
    expect(viewOfFiles(ctx.files.getState(), id).mode).toBe('changed')
    runAppCommand('files.toggleChanged', ctx)
    expect(viewOfFiles(ctx.files.getState(), id).mode).toBe('all')
    runAppCommand('files.toggle', ctx)
    await tick()
    expect(ctx.settings.getState().settings.filesOpen).toBe(false)
  })

  it('switches views and starts, restarts and stops the server', async () => {
    const stop = vi.fn<(id: string) => Promise<void>>(() => Promise.resolve())
    const api = installFakeApi()
    api.server.stop = stop
    const ctx = context()
    const id = ctx.projects.getState().addProject({
      path: '/code/aurora',
      name: 'aurora',
      color: 'teal',
      groupId: null
    })
    if (!id) throw new Error('Project not added')
    ctx.projects.getState().select(id)

    // No command yet: ⌘⇧R shows the server view so it can be typed.
    runAppCommand('server.startStop', ctx)
    expect(viewOf(ctx.servers.getState(), id)).toBe('server')
    expect(ctx.startServer).not.toHaveBeenCalled()

    runAppCommand('view.terminal', ctx)
    ctx.projects.getState().updateProject(id, { serverCommand: 'npm run dev' })
    runAppCommand('server.startStop', ctx)
    expect(ctx.startServer).toHaveBeenCalledWith(id, 'npm run dev')
    expect(viewOf(ctx.servers.getState(), id)).toBe('split')
    runAppCommand('view.split', ctx)
    expect(viewOf(ctx.servers.getState(), id)).toBe('terminal')
    runAppCommand('view.agents', ctx)
    expect(viewOf(ctx.servers.getState(), id)).toBe('agents')
    runAppCommand('view.agents', ctx)
    expect(viewOf(ctx.servers.getState(), id)).toBe('terminal')

    const run = ctx.servers.getState().begin(id)
    ctx.servers.getState().started(id, run, 'pty-7')
    runAppCommand('server.restart', ctx)
    await tick()
    expect(stop).toHaveBeenCalledWith('pty-7')
    expect(ctx.servers.getState().servers[id]?.run).toBe(run + 1)

    ctx.servers.getState().started(id, run + 1, 'pty-8')
    runAppCommand('server.startStop', ctx)
    await tick()
    expect(stop).toHaveBeenLastCalledWith('pty-8')
  })

  it('switches the active code tab between code and changes, and leaves terminals alone', () => {
    const ctx = context()
    runAppCommand('code.toggleChanges', ctx)
    const terminal = activeKeyOf(ctx.terminals.getState())
    expect(viewOfCode(ctx.code.getState(), terminal ?? '').mode).toBe('code')

    ctx.terminals.getState().openFile('src/orbits.ts')
    const file = activeKeyOf(ctx.terminals.getState()) ?? ''
    runAppCommand('code.toggleChanges', ctx)
    expect(viewOfCode(ctx.code.getState(), file).mode).toBe('changes')
    runAppCommand('code.toggleChanges', ctx)
    expect(viewOfCode(ctx.code.getState(), file).mode).toBe('code')
  })
})

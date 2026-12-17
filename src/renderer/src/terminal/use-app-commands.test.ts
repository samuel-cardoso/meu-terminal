import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_PROJECTS } from '@shared/projects'
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings'
import { createProjectsStore } from '@renderer/state/projects'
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
    addProject: vi.fn(),
    openQuickSwitcher: vi.fn()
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
    runAppCommand('projects.quickOpen', ctx)
    expect(ctx.addProject).toHaveBeenCalledOnce()
    expect(ctx.openQuickSwitcher).toHaveBeenCalledOnce()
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
})

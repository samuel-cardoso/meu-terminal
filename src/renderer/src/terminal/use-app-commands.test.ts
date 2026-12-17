import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/settings'
import { createSettingsStore } from '@renderer/state/settings'
import { createTerminalsStore } from '@renderer/state/terminals'
import { installFakeApi } from '@renderer/test/fake-api'
import { runAppCommand } from './use-app-commands'

describe('runAppCommand', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('opens, switches and closes tabs', () => {
    const terminals = createTerminalsStore()
    const settings = createSettingsStore({ ...DEFAULT_SETTINGS })
    runAppCommand('tabs.new', terminals, settings)
    runAppCommand('tabs.new', terminals, settings)
    const [first] = terminals.getState().tabs
    runAppCommand('tabs.select.1', terminals, settings)
    expect(terminals.getState().activeKey).toBe(first?.key)
    runAppCommand('tabs.close', terminals, settings)
    expect(terminals.getState().tabs).toHaveLength(1)
  })

  it('changes the text size within its limits', async () => {
    const terminals = createTerminalsStore()
    const settings = createSettingsStore({ ...DEFAULT_SETTINGS, terminalFontSize: 21 })
    runAppCommand('font.increase', terminals, settings)
    await Promise.resolve()
    runAppCommand('font.increase', terminals, settings)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(settings.getState().settings.terminalFontSize).toBe(22)
    runAppCommand('font.reset', terminals, settings)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(settings.getState().settings.terminalFontSize).toBe(16)
  })

  it('toggles the theme', async () => {
    const terminals = createTerminalsStore()
    const settings = createSettingsStore({ ...DEFAULT_SETTINGS })
    runAppCommand('theme.toggle', terminals, settings)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(settings.getState().settings.theme).toBe('light')
  })
})

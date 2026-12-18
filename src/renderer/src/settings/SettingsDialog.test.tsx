import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type Settings, type SettingsPatch } from '@shared/settings'
import { createSettingsStore } from '@renderer/state/settings'
import { SettingsProvider } from '@renderer/state/SettingsProvider'
import { installFakeApi } from '@renderer/test/fake-api'
import { SettingsDialog } from './SettingsDialog'

function renderDialog(initial: Partial<Settings> = {}) {
  // Like the main process: each change lands on what was saved before.
  let saved: Settings = { ...DEFAULT_SETTINGS, ...initial }
  const update = vi.fn((patch: SettingsPatch) => {
    saved = { ...saved, ...patch }
    return Promise.resolve(saved)
  })
  installFakeApi({ update })
  const store = createSettingsStore({ ...DEFAULT_SETTINGS, ...initial })
  const onClose = vi.fn()
  render(
    <SettingsProvider store={store}>
      <SettingsDialog
        fonts={['jetbrains-mono', 'menlo']}
        systemTheme={() => 'light'}
        onClose={onClose}
      />
    </SettingsProvider>
  )
  return { store, update, onClose }
}

describe('SettingsDialog', () => {
  it('shows the current settings', () => {
    renderDialog()
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Bar' })).toBeChecked()
    expect(screen.getByRole('combobox', { name: 'Font' })).toHaveValue('jetbrains-mono')
    expect(screen.getByRole('slider', { name: 'Size' })).toHaveValue('16')
    expect(screen.getByRole('switch', { name: 'Blink' })).not.toBeChecked()
  })

  it('applies and saves each change at once', async () => {
    const { store, update } = renderDialog()
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Block' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Font' }), 'menlo')
    await user.click(screen.getByRole('radio', { name: 'Compact' }))
    await user.click(screen.getByRole('switch', { name: 'Blink' }))
    await user.click(screen.getByRole('radio', { name: 'Side by side' }))

    expect(update).toHaveBeenCalledWith({ cursorStyle: 'block' })
    expect(update).toHaveBeenCalledWith({ fontFamily: 'menlo' })
    expect(update).toHaveBeenCalledWith({ lineSpacing: 'compact' })
    expect(update).toHaveBeenCalledWith({ cursorBlink: true })
    expect(update).toHaveBeenCalledWith({ diffLayout: 'split' })
    expect(store.getState().settings).toMatchObject({
      cursorStyle: 'block',
      fontFamily: 'menlo',
      lineSpacing: 'compact',
      cursorBlink: true,
      diffLayout: 'split'
    })
    expect(document.documentElement.style.getPropertyValue('--font-family')).toContain('Menlo')
  })

  it('follows the Mac when asked, and stops when a theme is picked', async () => {
    const { store, update } = renderDialog()
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Same as the Mac' }))
    expect(update).toHaveBeenLastCalledWith({ theme: 'light', themeFollowsSystem: true })
    expect(store.getState().settings.theme).toBe('light')

    await user.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(update).toHaveBeenLastCalledWith({ theme: 'dark', themeFollowsSystem: false })
  })

  it('keeps a font that is no longer found on the list', () => {
    renderDialog({ fontFamily: 'hack' })
    expect(screen.getByRole('combobox', { name: 'Font' })).toHaveValue('hack')
  })

  it('restores the defaults but leaves the panels alone', async () => {
    const { store } = renderDialog({
      cursorStyle: 'block',
      fontFamily: 'menlo',
      terminalFontSize: 20,
      sidebarOpen: false
    })
    await userEvent.click(screen.getByRole('button', { name: 'Restore defaults' }))
    expect(store.getState().settings).toMatchObject({
      cursorStyle: 'bar',
      fontFamily: 'jetbrains-mono',
      terminalFontSize: 16,
      sidebarOpen: false
    })
  })

  it('closes with Done', async () => {
    const { onClose } = renderDialog()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})

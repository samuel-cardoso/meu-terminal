import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type SettingsPatch } from '@shared/settings'
import { createSettingsStore } from '@renderer/state/settings'
import { SettingsProvider } from '@renderer/state/SettingsProvider'
import { installFakeApi } from '@renderer/test/fake-api'
import { FontSizeControl } from './FontSizeControl'

function renderControl(terminalFontSize: number) {
  const update = vi.fn((patch: SettingsPatch) => Promise.resolve({ ...DEFAULT_SETTINGS, ...patch }))
  installFakeApi({ update })
  const store = createSettingsStore({ ...DEFAULT_SETTINGS, terminalFontSize })
  render(
    <SettingsProvider store={store}>
      <FontSizeControl />
    </SettingsProvider>
  )
  return { update, store }
}

describe('FontSizeControl', () => {
  it('makes the text bigger and saves it', async () => {
    const { update, store } = renderControl(16)
    await userEvent.click(screen.getByRole('button', { name: /Bigger text/ }))
    expect(update).toHaveBeenCalledWith({ terminalFontSize: 17 })
    expect(store.getState().settings.terminalFontSize).toBe(17)
    expect(screen.getByRole('group', { name: 'Text size 17' })).toBeInTheDocument()
  })

  it('stops at the smallest size', () => {
    renderControl(13)
    expect(screen.getByRole('button', { name: /Smaller text/ })).toBeDisabled()
  })
})

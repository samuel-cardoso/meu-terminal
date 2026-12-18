import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type SettingsPatch } from '@shared/settings'
import { createSettingsStore } from '@renderer/state/settings'
import { SettingsProvider } from '@renderer/state/SettingsProvider'
import { installFakeApi } from '@renderer/test/fake-api'
import { ThemeToggle } from './ThemeToggle'

function renderToggle() {
  const store = createSettingsStore({ ...DEFAULT_SETTINGS })
  render(
    <SettingsProvider store={store}>
      <ThemeToggle />
    </SettingsProvider>
  )
  return store
}

describe('ThemeToggle', () => {
  it('switches to the light theme and saves it', async () => {
    const update = vi.fn((patch: SettingsPatch) =>
      Promise.resolve({ ...DEFAULT_SETTINGS, ...patch })
    )
    installFakeApi({ update })
    const store = renderToggle()

    await userEvent.click(screen.getByRole('button', { name: /light theme/i }))

    expect(update).toHaveBeenCalledWith({ theme: 'light' })
    expect(store.getState().settings.theme).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(screen.getByRole('button', { name: /dark theme/i })).toBeInTheDocument()
  })

  it('rolls back when saving fails', async () => {
    installFakeApi({ update: () => Promise.reject(new Error('disk full')) })
    const store = renderToggle()

    await userEvent.click(screen.getByRole('button', { name: /light theme/i }))

    expect(store.getState().settings.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})

import { vi } from 'vitest'
import type { MeuTerminalApi } from '@shared/ipc'
import { DEFAULT_SETTINGS, type Settings, type SettingsPatch } from '@shared/settings'

/** Installs a fake `window.meuTerminal` for component tests. */
export function installFakeApi(
  overrides: { update?: (patch: SettingsPatch) => Promise<Settings> } = {}
): MeuTerminalApi {
  const api: MeuTerminalApi = {
    platform: 'darwin',
    settings: {
      get: () => Promise.resolve(DEFAULT_SETTINGS),
      update:
        overrides.update ??
        vi.fn((patch: SettingsPatch) => Promise.resolve({ ...DEFAULT_SETTINGS, ...patch }))
    },
    terminal: {
      create: vi.fn(() => Promise.resolve({ id: 'pty-1', shell: '/bin/zsh' })),
      write: vi.fn(),
      resize: vi.fn(),
      kill: vi.fn(),
      onData: vi.fn(() => () => undefined),
      onExit: vi.fn(() => () => undefined)
    },
    openExternal: vi.fn(() => Promise.resolve()),
    onCommand: vi.fn(() => () => undefined)
  }
  Object.defineProperty(window, 'meuTerminal', { value: api, configurable: true })
  return api
}

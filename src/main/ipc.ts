import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { IpcChannel } from '@shared/ipc'
import { parseSettingsPatch, type Settings } from '@shared/settings'
import { isAppUrl } from './navigation'
import type { SettingsStore } from './settings-store'

interface IpcDeps {
  store: SettingsStore
  getAppUrl: () => string
  onSettingsChanged: (settings: Settings) => void
}

export function registerIpcHandlers({ store, getAppUrl, onSettingsChanged }: IpcDeps): void {
  /** Only our own page may call into the main process. */
  const assertTrustedSender = (event: IpcMainInvokeEvent): void => {
    const url = event.senderFrame?.url ?? ''
    if (!isAppUrl(url, getAppUrl())) {
      throw new Error('Blocked IPC call from an untrusted frame')
    }
  }

  ipcMain.handle(IpcChannel.SettingsGet, (event) => {
    assertTrustedSender(event)
    return store.current
  })

  ipcMain.handle(IpcChannel.SettingsUpdate, async (event, input: unknown) => {
    assertTrustedSender(event)
    const patch = parseSettingsPatch(input)
    if (!patch) throw new Error('Invalid settings patch')
    const settings = await store.update(patch)
    onSettingsChanged(settings)
    return settings
  })
}

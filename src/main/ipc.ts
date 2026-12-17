import { ipcMain, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { IpcChannel } from '@shared/ipc'
import { isPtyId, isPtyWrite, parsePtyCreateOptions, parsePtySize } from '@shared/pty'
import { parseSettingsPatch, type Settings } from '@shared/settings'
import { isAppUrl, isExternalWebUrl } from './navigation'
import type { PtyManager } from './pty-manager'
import type { SettingsStore } from './settings-store'

interface IpcDeps {
  store: SettingsStore
  ptys: PtyManager
  getAppUrl: () => string
  onSettingsChanged: (settings: Settings) => void
}

export function registerIpcHandlers({ store, ptys, getAppUrl, onSettingsChanged }: IpcDeps): void {
  /** Only our own page may call into the main process. */
  const isTrusted = (event: IpcMainInvokeEvent | IpcMainEvent): boolean =>
    isAppUrl(event.senderFrame?.url ?? '', getAppUrl())

  const assertTrustedSender = (event: IpcMainInvokeEvent): void => {
    if (!isTrusted(event)) throw new Error('Blocked IPC call from an untrusted frame')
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

  ipcMain.handle(IpcChannel.PtyCreate, (event, input: unknown) => {
    assertTrustedSender(event)
    const options = parsePtyCreateOptions(input)
    if (!options) throw new Error('Invalid terminal options')
    return ptys.create(event.sender.id, options)
  })

  // Keystrokes and resizes are fire-and-forget: no round trip per key.
  ipcMain.on(IpcChannel.PtyWrite, (event, id: unknown, data: unknown) => {
    if (!isTrusted(event) || !isPtyId(id) || !isPtyWrite(data)) return
    ptys.write(event.sender.id, id, data)
  })

  ipcMain.on(IpcChannel.PtyResize, (event, id: unknown, size: unknown) => {
    const parsed = parsePtySize(size)
    if (!isTrusted(event) || !isPtyId(id) || !parsed) return
    ptys.resize(event.sender.id, id, parsed.cols, parsed.rows)
  })

  ipcMain.on(IpcChannel.PtyKill, (event, id: unknown) => {
    if (!isTrusted(event) || !isPtyId(id)) return
    ptys.kill(event.sender.id, id)
  })

  ipcMain.handle(IpcChannel.OpenExternal, async (event, url: unknown) => {
    assertTrustedSender(event)
    if (typeof url !== 'string' || !isExternalWebUrl(url)) throw new Error('Invalid link')
    await shell.openExternal(url)
  })
}

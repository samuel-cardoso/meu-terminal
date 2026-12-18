import { ipcMain, type IpcMainEvent, type WebContents } from 'electron'
import { IpcChannel } from '@shared/ipc'

/** How long a closing window waits for the page to finish its writes. */
export const FLUSH_TIMEOUT_MS = 3000

let lastRequest = 0

/**
 * Asks the page to finish its writes (unsaved editor text) and resolves
 * once it says it has, or after the timeout, so a stuck page never keeps
 * the window open.
 */
export function requestFlush(contents: WebContents, timeoutMs = FLUSH_TIMEOUT_MS): Promise<void> {
  const request = ++lastRequest
  return new Promise((done) => {
    const finish = (): void => {
      clearTimeout(timer)
      ipcMain.removeListener(IpcChannel.AppFlushed, onFlushed)
      done()
    }
    const onFlushed = (event: IpcMainEvent, answer: unknown): void => {
      if (event.sender.id === contents.id && answer === request) finish()
    }
    const timer = setTimeout(finish, timeoutMs)
    ipcMain.on(IpcChannel.AppFlushed, onFlushed)
    if (contents.isDestroyed()) finish()
    else contents.send(IpcChannel.AppFlush, request)
  })
}

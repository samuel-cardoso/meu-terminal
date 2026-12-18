import { app, session, shell } from 'electron'
import { isAppUrl, isExternalWebUrl } from './navigation'

/**
 * App-wide hardening, following Electron's security checklist:
 * no new windows, no navigation away from the app, no <webview>, and no
 * permission prompts (camera, notifications, ...) unless we add them on
 * purpose later.
 */
export function hardenApp(getAppUrl: () => string): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (isExternalWebUrl(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })

    contents.on('will-navigate', (event, url) => {
      if (!isAppUrl(url, getAppUrl())) event.preventDefault()
    })

    contents.on('will-attach-webview', (event) => {
      event.preventDefault()
    })
  })

  void app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
      callback(false)
    })
    session.defaultSession.setPermissionCheckHandler(() => false)
  })
}

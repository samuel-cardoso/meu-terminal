/**
 * Decides whether the renderer may navigate to `target`. Only the app's
 * own page is allowed: the dev server origin in development, or the
 * bundled index.html file in production.
 */
export function isAppUrl(target: string, appUrl: string): boolean {
  let parsedTarget: URL
  let parsedApp: URL
  try {
    parsedTarget = new URL(target)
    parsedApp = new URL(appUrl)
  } catch {
    return false
  }
  if (parsedApp.protocol === 'file:') {
    return parsedTarget.protocol === 'file:' && parsedTarget.pathname === parsedApp.pathname
  }
  return parsedTarget.origin === parsedApp.origin
}

/** Only plain web links may be handed to the system browser. */
export function isExternalWebUrl(target: string): boolean {
  try {
    const { protocol } = new URL(target)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

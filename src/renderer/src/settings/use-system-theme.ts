import { useEffect } from 'react'
import { useStore } from 'zustand'
import type { Theme } from '@shared/settings'
import type { SettingsStoreHook } from '@renderer/state/settings'

const QUERY = '(prefers-color-scheme: dark)'

/** The Mac's appearance right now. */
export function systemTheme(): Theme {
  return window.matchMedia(QUERY).matches ? 'dark' : 'light'
}

/** While the theme follows the Mac, switches with it. */
export function useSystemTheme(store: SettingsStoreHook): void {
  const follows = useStore(store, (state) => state.settings.themeFollowsSystem)
  useEffect(() => {
    if (!follows) return
    const media = window.matchMedia(QUERY)
    const follow = (): void => {
      void store
        .getState()
        .followSystemTheme(media.matches ? 'dark' : 'light')
        .catch(() => undefined)
    }
    follow()
    media.addEventListener('change', follow)
    return () => {
      media.removeEventListener('change', follow)
    }
  }, [follows, store])
}

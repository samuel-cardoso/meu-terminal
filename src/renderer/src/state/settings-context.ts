import { createContext, useContext } from 'react'
import type { SettingsStoreHook } from './settings'

export const SettingsContext = createContext<SettingsStoreHook | null>(null)

export function useSettingsStore(): SettingsStoreHook {
  const store = useContext(SettingsContext)
  if (!store) throw new Error('useSettingsStore must be used inside <SettingsProvider>')
  return store
}

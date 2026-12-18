import type { ReactNode } from 'react'
import type { SettingsStoreHook } from './settings'
import { SettingsContext } from './settings-context'

export function SettingsProvider({
  store,
  children
}: {
  store: SettingsStoreHook
  children: ReactNode
}) {
  return <SettingsContext value={store}>{children}</SettingsContext>
}

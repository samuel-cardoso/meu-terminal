import { NO_UPDATE, RELEASES_PAGE_URL, type UpdateState } from '@shared/update'
import type { Updater } from './updater'

/** What the page may ask of the updater. The links it opens come from here, never from the page. */
export interface UpdateControls {
  current(): UpdateState
  download(): Promise<void>
  restart(): void
  openPage(): Promise<void>
}

export function updateControls(
  updater: Updater | null,
  deps: { restart: () => void; openExternal: (url: string) => Promise<void> }
): UpdateControls {
  return {
    current: () => updater?.current ?? NO_UPDATE,
    download: async () => {
      await updater?.download()
    },
    restart: () => {
      if (updater?.isReady) deps.restart()
    },
    openPage: async () => {
      const state = updater?.current
      const url =
        state && (state.kind === 'available' || state.kind === 'failed')
          ? state.pageUrl
          : RELEASES_PAGE_URL
      await deps.openExternal(url)
    }
  }
}

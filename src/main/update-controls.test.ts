import { describe, expect, it, vi } from 'vitest'
import { RELEASES_PAGE_URL } from '@shared/update'
import { updateControls } from './update-controls'
import type { Updater } from './updater'

const fakeUpdater = (current: Updater['current']) =>
  ({
    current,
    isReady: current.kind === 'ready',
    download: vi.fn(() => Promise.resolve())
  }) as unknown as Updater

describe('updateControls', () => {
  it('restarts only once a new version is ready', () => {
    const restart = vi.fn()
    const openExternal = vi.fn(() => Promise.resolve())
    updateControls(fakeUpdater({ kind: 'downloading', version: '0.3.0' }), {
      restart,
      openExternal
    }).restart()
    expect(restart).not.toHaveBeenCalled()

    updateControls(fakeUpdater({ kind: 'ready', version: '0.3.0' }), {
      restart,
      openExternal
    }).restart()
    expect(restart).toHaveBeenCalledOnce()
  })

  it('opens the release page the updater found, or the list of releases', async () => {
    const openExternal = vi.fn(() => Promise.resolve())
    const pageUrl = `${RELEASES_PAGE_URL}/tag/v0.3.0`
    await updateControls(
      fakeUpdater({ kind: 'available', version: '0.3.0', pageUrl, blocked: 'location' }),
      { restart: vi.fn(), openExternal }
    ).openPage()
    expect(openExternal).toHaveBeenLastCalledWith(pageUrl)

    await updateControls(null, { restart: vi.fn(), openExternal }).openPage()
    expect(openExternal).toHaveBeenLastCalledWith(RELEASES_PAGE_URL)
  })

  it('reports no update when the app can’t look for one', () => {
    expect(updateControls(null, { restart: vi.fn(), openExternal: vi.fn() }).current()).toEqual({
      kind: 'none'
    })
  })
})

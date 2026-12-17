import { describe, expect, it, vi } from 'vitest'
import { createTerminalsStore } from './terminals'

describe('terminals store', () => {
  it('opens tabs and focuses the newest', () => {
    const store = createTerminalsStore()
    const first = store.getState().newTab()
    const second = store.getState().newTab()
    expect(store.getState().tabs.map((tab) => tab.key)).toEqual([first, second])
    expect(store.getState().activeKey).toBe(second)
  })

  it('focuses the neighbour when the active tab closes', () => {
    const store = createTerminalsStore()
    const a = store.getState().newTab()
    const b = store.getState().newTab()
    const c = store.getState().newTab()
    store.getState().select(b)
    store.getState().closeActive()
    expect(store.getState().activeKey).toBe(c)
    store.getState().closeTab(c)
    expect(store.getState().activeKey).toBe(a)
  })

  it('reports when the last tab closes', () => {
    const onLastTabClosed = vi.fn()
    const store = createTerminalsStore({ onLastTabClosed })
    const key = store.getState().newTab()
    store.getState().closeTab(key)
    expect(onLastTabClosed).toHaveBeenCalledOnce()
    expect(store.getState().activeKey).toBeNull()
  })

  it('cycles with next and previous', () => {
    const store = createTerminalsStore()
    const a = store.getState().newTab()
    store.getState().newTab()
    const c = store.getState().newTab()
    store.getState().next()
    expect(store.getState().activeKey).toBe(a)
    store.getState().previous()
    expect(store.getState().activeKey).toBe(c)
  })

  it('selects by position, with 9 meaning the last tab', () => {
    const store = createTerminalsStore()
    const a = store.getState().newTab()
    store.getState().newTab()
    const c = store.getState().newTab()
    store.getState().selectIndex(1)
    expect(store.getState().activeKey).toBe(a)
    store.getState().selectIndex(9)
    expect(store.getState().activeKey).toBe(c)
    store.getState().selectIndex(5)
    expect(store.getState().activeKey).toBe(c)
  })

  it('ignores empty titles', () => {
    const store = createTerminalsStore({ defaultTitle: 'zsh' })
    const key = store.getState().newTab()
    store.getState().setTitle(key, '   ')
    expect(store.getState().tabs[0]?.title).toBe('zsh')
    store.getState().setTitle(key, ' ~/code ')
    expect(store.getState().tabs[0]?.title).toBe('~/code')
  })
})

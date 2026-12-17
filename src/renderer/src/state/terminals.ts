import { create } from 'zustand'

export interface TerminalTab {
  /** Local key; the shell process gets its own id from the main process. */
  key: string
  title: string
}

export interface TerminalsState {
  tabs: TerminalTab[]
  activeKey: string | null
  newTab: () => string
  closeTab: (key: string) => void
  closeActive: () => void
  select: (key: string) => void
  /** ⌘1…⌘9. ⌘9 always goes to the last tab, like browsers do. */
  selectIndex: (position: number) => void
  next: () => void
  previous: () => void
  setTitle: (key: string, title: string) => void
}

let counter = 0
const nextKey = (): string => `tab-${String(++counter)}`

export interface TerminalsOptions {
  /** Called when the last tab closes. */
  onLastTabClosed?: () => void
  defaultTitle?: string
}

export const createTerminalsStore = ({
  onLastTabClosed,
  defaultTitle = 'shell'
}: TerminalsOptions = {}) =>
  create<TerminalsState>()((set, get) => {
    const step = (delta: number): void => {
      const { tabs, activeKey } = get()
      if (tabs.length === 0) return
      const index = tabs.findIndex((tab) => tab.key === activeKey)
      const target = tabs[(index + delta + tabs.length) % tabs.length]
      if (target) set({ activeKey: target.key })
    }

    return {
      tabs: [],
      activeKey: null,

      newTab() {
        const key = nextKey()
        set(({ tabs }) => ({ tabs: [...tabs, { key, title: defaultTitle }], activeKey: key }))
        return key
      },

      closeTab(key) {
        const { tabs, activeKey } = get()
        const index = tabs.findIndex((tab) => tab.key === key)
        if (index === -1) return
        const remaining = tabs.filter((tab) => tab.key !== key)
        let nextActive = activeKey
        if (activeKey === key) {
          // Focus the tab to the right, or the left one when closing the last.
          nextActive = (remaining[index] ?? remaining[index - 1])?.key ?? null
        }
        set({ tabs: remaining, activeKey: nextActive })
        if (remaining.length === 0) onLastTabClosed?.()
      },

      closeActive() {
        const { activeKey } = get()
        if (activeKey) get().closeTab(activeKey)
      },

      select(key) {
        if (get().tabs.some((tab) => tab.key === key)) set({ activeKey: key })
      },

      selectIndex(position) {
        const { tabs } = get()
        const target = position >= 9 ? tabs.at(-1) : tabs[position - 1]
        if (target) set({ activeKey: target.key })
      },

      next() {
        step(1)
      },

      previous() {
        step(-1)
      },

      setTitle(key, title) {
        const clean = title.trim()
        if (!clean) return
        set(({ tabs }) => ({
          tabs: tabs.map((tab) => (tab.key === key ? { ...tab, title: clean } : tab))
        }))
      }
    }
  })

export type TerminalsStoreHook = ReturnType<typeof createTerminalsStore>

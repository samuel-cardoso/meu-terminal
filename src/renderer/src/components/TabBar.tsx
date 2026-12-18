import { useRef, type KeyboardEvent } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useMessages } from '@renderer/i18n/use-messages'
import { activeKeyOf, tabsOf, type TerminalsStoreHook } from '@renderer/state/terminals'
import buttons from './IconButton.module.css'
import styles from './TabBar.module.css'

/** A terminal window with a plus: opens a new terminal tab. */
const NewTerminalIcon = () => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M21 12V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8" />
    <path d="m7 9 3 3-3 3" />
    <path d="M18.5 15v6M15.5 18h6" />
  </svg>
)

const CloseIcon = () => (
  <svg
    aria-hidden="true"
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

/**
 * The strip of terminal tabs. Follows the WAI-ARIA tabs pattern: one tab
 * stop for the whole list, arrow keys move between tabs, Delete closes.
 */
/** Marks a tab that holds a file instead of a terminal. */
const FileIcon = () => (
  <svg
    aria-hidden="true"
    className={styles.fileIcon}
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
  </svg>
)

export function TabBar({ store }: { store: TerminalsStoreHook }) {
  const t = useMessages()
  // Only the tabs of the project on screen.
  const tabs = useStore(
    store,
    useShallow((state) => tabsOf(state, state.projectId))
  )
  const activeKey = useStore(store, activeKeyOf)
  const { select, closeTab, newTab } = store.getState()
  const listRef = useRef<HTMLDivElement>(null)

  const focusTab = (key: string): void => {
    select(key)
    listRef.current?.querySelector<HTMLElement>(`#tab-${CSS.escape(key)}`)?.focus()
  }

  const onKeyDown = (event: KeyboardEvent, index: number): void => {
    const move = (target: number): void => {
      const tab = tabs[(target + tabs.length) % tabs.length]
      if (tab) focusTab(tab.key)
      event.preventDefault()
    }
    if (event.key === 'ArrowRight') move(index + 1)
    else if (event.key === 'ArrowLeft') move(index - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(tabs.length - 1)
    else if (event.key === 'Delete') {
      const tab = tabs[index]
      if (tab) closeTab(tab.key)
      event.preventDefault()
    }
  }

  return (
    <div className={styles.bar}>
      <div ref={listRef} className={styles.list} role="tablist" aria-label={t.tabsLabel}>
        {tabs.map((tab, index) => {
          const selected = tab.key === activeKey
          return (
            <div key={tab.key} className={styles.tab} data-selected={selected}>
              <button
                type="button"
                role="tab"
                id={`tab-${tab.key}`}
                aria-selected={selected}
                aria-controls={`panel-${tab.key}`}
                tabIndex={selected ? 0 : -1}
                className={styles.tabButton}
                title={tab.path ?? tab.title}
                onClick={(event) => {
                  select(tab.key)
                  // A mouse click hands the keyboard to the terminal; keys keep it here.
                  if (event.detail > 0) event.currentTarget.blur()
                }}
                onKeyDown={(event) => {
                  onKeyDown(event, index)
                }}
              >
                <span className={styles.number} aria-hidden="true">
                  {index < 9 ? index + 1 : ''}
                </span>
                {tab.kind === 'file' && <FileIcon />}
                <span className={styles.title}>{tab.title}</span>
              </button>
              {/* Only tabs belong in a tab list, so the keyboard and screen readers close a
                  tab with Delete (or ⌘W) and this button is for the mouse. */}
              <button
                type="button"
                className={styles.close}
                aria-hidden="true"
                title={t.closeTab(tab.title)}
                tabIndex={-1}
                onClick={() => {
                  closeTab(tab.key)
                }}
              >
                <CloseIcon />
              </button>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className={`${styles.add} ${buttons.tip}`}
        aria-label={t.newTab}
        data-tip={`${t.newTab} (⌘T)`}
        onClick={() => {
          newTab()
        }}
      >
        <NewTerminalIcon />
      </button>
    </div>
  )
}

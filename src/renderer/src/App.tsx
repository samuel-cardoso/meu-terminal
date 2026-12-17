import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { TabBar } from './components/TabBar'
import { TitleBar } from './components/TitleBar'
import { useMessages } from './i18n/use-messages'
import { useSettingsStore } from './state/settings-context'
import { createTerminalsStore } from './state/terminals'
import { TerminalView } from './terminal/TerminalView'
import { useAppCommands } from './terminal/use-app-commands'
import styles from './App.module.css'

export function App() {
  const t = useMessages()
  const settings = useSettingsStore()
  const theme = useStore(settings, (state) => state.settings.theme)
  const fontSize = useStore(settings, (state) => state.settings.terminalFontSize)
  // Closing the last tab closes the window, like Terminal.app.
  const [terminals] = useState(() =>
    createTerminalsStore({
      onLastTabClosed: () => {
        window.close()
      }
    })
  )
  const tabs = useStore(terminals, (state) => state.tabs)
  const activeKey = useStore(terminals, (state) => state.activeKey)
  const { setTitle, closeTab } = terminals.getState()

  useAppCommands(terminals, settings)

  useEffect(() => {
    if (terminals.getState().tabs.length === 0) terminals.getState().newTab()
  }, [terminals])

  return (
    <div className={styles.app}>
      <TitleBar title={t.appName} />
      <TabBar store={terminals} />
      <main className={styles.main}>
        {tabs.map((tab) => (
          <TerminalView
            key={tab.key}
            tabKey={tab.key}
            active={tab.key === activeKey}
            theme={theme}
            fontSize={fontSize}
            onTitleChange={setTitle}
            onExit={closeTab}
          />
        ))}
      </main>
    </div>
  )
}

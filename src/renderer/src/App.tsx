import { TitleBar } from './components/TitleBar'
import { Welcome } from './components/Welcome'
import { useMessages } from './i18n/use-messages'
import styles from './App.module.css'

export function App() {
  const t = useMessages()
  return (
    <div className={styles.app}>
      <TitleBar title={t.appName} />
      <main className={styles.main}>
        <Welcome />
      </main>
    </div>
  )
}

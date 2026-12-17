import { useMessages } from '@renderer/i18n/use-messages'
import { Logo } from './Logo'
import styles from './Welcome.module.css'

/** Empty state shown until the terminal lands in phase 1. */
export function Welcome() {
  const t = useMessages()
  return (
    <section className={styles.welcome} aria-labelledby="welcome-title">
      <Logo size={64} />
      <h1 id="welcome-title" className={styles.title}>
        {t.welcomeTitle}
        <span className={styles.cursor} aria-hidden="true" />
      </h1>
      <p className={styles.body}>{t.welcomeBody}</p>
    </section>
  )
}

import { useMessages } from '@renderer/i18n/use-messages'
import { FilesToggle } from './FilesToggle'
import { FontSizeControl } from './FontSizeControl'
import { Logo } from './Logo'
import { SidebarToggle } from './SidebarToggle'
import { ThemeToggle } from './ThemeToggle'
import styles from './TitleBar.module.css'

/**
 * The app's own title bar. The whole bar drags the window; buttons opt out.
 * On macOS the left side leaves room for the traffic lights; elsewhere the
 * right side leaves room for the native window buttons.
 */
export function TitleBar({ title, hasFiles }: { title: string; hasFiles: boolean }) {
  const t = useMessages()
  const platform = window.meuTerminal.platform

  return (
    <header className={styles.bar} data-platform={platform} aria-label={t.titleBarLabel}>
      <div className={styles.start}>
        <SidebarToggle />
      </div>
      <div className={styles.title}>
        <Logo size={20} />
        <span>{title}</span>
      </div>
      <div className={styles.end}>
        <FontSizeControl />
        <ThemeToggle />
        {hasFiles && <FilesToggle />}
      </div>
    </header>
  )
}

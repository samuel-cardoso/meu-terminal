import type { ReactNode } from 'react'
import { useMessages } from '@renderer/i18n/use-messages'
import { FilesToggle } from './FilesToggle'
import { Logo } from './Logo'
import { NewProjectButton } from './NewProjectButton'
import { SettingsButton } from './SettingsButton'
import { SidebarToggle } from './SidebarToggle'
import styles from './TitleBar.module.css'

/**
 * The app's own title bar. The whole bar drags the window; buttons opt out.
 * On macOS the left side leaves room for the traffic lights; elsewhere the
 * right side leaves room for the native window buttons.
 */
export function TitleBar({
  title,
  hasFiles,
  views,
  onAddProject,
  onOpenSettings
}: {
  title: string
  hasFiles: boolean
  /** The view icons (Server, Terminal, Split, Agents) for the project on screen. */
  views?: ReactNode
  onAddProject: () => void
  onOpenSettings: () => void
}) {
  const t = useMessages()
  const platform = window.meuTerminal.platform

  return (
    <header className={styles.bar} data-platform={platform} aria-label={t.titleBarLabel}>
      <div className={styles.start}>
        <SidebarToggle />
        <NewProjectButton onAdd={onAddProject} />
      </div>
      <div className={styles.title}>
        <Logo size={20} />
        <span>{title}</span>
      </div>
      <div className={styles.end}>
        {views}
        <SettingsButton onOpen={onOpenSettings} />
        {hasFiles && <FilesToggle />}
      </div>
    </header>
  )
}

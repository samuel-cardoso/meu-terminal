import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { displayPath, type Project, type ProjectGroup } from '@shared/projects'
import { useMessages } from '@renderer/i18n/use-messages'
import { matchesQuery, normalize } from '@renderer/state/projects'
import styles from './QuickSwitcher.module.css'

interface QuickSwitcherProps {
  projects: readonly Project[]
  groups: readonly ProjectGroup[]
  homeDir: string
  activeId: string | null
  onPick: (projectId: string | null) => void
  onClose: () => void
}

interface Item {
  id: string | null
  name: string
  hint: string
  color: string
}

/**
 * ⌘K: type part of a project's name, pick it with the arrow keys and
 * Enter. Follows the ARIA combobox pattern with a listbox popup.
 */
export function QuickSwitcher({
  projects,
  groups,
  homeDir,
  activeId,
  onPick,
  onClose
}: QuickSwitcherProps) {
  const t = useMessages()
  const ref = useRef<HTMLDialogElement>(null)
  const inputId = useId()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const groupName = (id: string | null): string | undefined =>
    groups.find((group) => group.id === id)?.name

  const home: Item = { id: null, name: t.homeFolder, hint: '~', color: 'var(--color-accent)' }
  const items: Item[] = [
    ...(normalize(t.homeFolder).includes(normalize(query.trim())) || query.trim() === '~'
      ? [home]
      : []),
    ...projects
      .filter((project) => matchesQuery(project, query))
      .map((project) => ({
        id: project.id,
        name: project.name,
        hint: groupName(project.groupId) ?? displayPath(project.path, homeDir),
        color: `var(--project-${project.color})`
      }))
  ]
  const selected = Math.min(index, Math.max(items.length - 1, 0))
  const optionId = (position: number): string => `${listId}-${String(position)}`

  const pick = (item: Item | undefined): void => {
    if (item) onPick(item.id)
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label={t.quickOpenLabel}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        // A click on the empty area around the box closes it.
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className={styles.box}>
        <div className={styles.search}>
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <label htmlFor={inputId} className="visually-hidden">
            {t.quickOpenLabel}
          </label>
          <input
            id={inputId}
            className={styles.input}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={items.length > 0 ? optionId(selected) : undefined}
            placeholder={t.quickOpenPlaceholder}
            value={query}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value)
              setIndex(0)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                setIndex((selected + 1) % Math.max(items.length, 1))
                event.preventDefault()
              } else if (event.key === 'ArrowUp') {
                setIndex((selected - 1 + items.length) % Math.max(items.length, 1))
                event.preventDefault()
              } else if (event.key === 'Enter') {
                pick(items[selected])
                event.preventDefault()
              }
            }}
          />
          <kbd className={styles.esc}>esc</kbd>
        </div>
        <ul id={listId} role="listbox" aria-label={t.projectsLabel} className={styles.list}>
          {items.map((item, position) => (
            <li
              key={item.id ?? '~home'}
              id={optionId(position)}
              role="option"
              aria-selected={position === selected}
              aria-current={item.id === activeId ? 'true' : undefined}
              className={styles.option}
              style={{ '--row-color': item.color } as CSSProperties}
              onMouseMove={() => {
                if (position !== selected) setIndex(position)
              }}
              onClick={() => {
                pick(item)
              }}
            >
              <span aria-hidden="true" className={styles.dot} />
              <span className={styles.name}>{item.name}</span>
              <span className={styles.hint}>{item.hint}</span>
            </li>
          ))}
        </ul>
        {items.length === 0 && <p className={styles.none}>{t.quickOpenNone}</p>}
      </div>
    </dialog>
  )
}

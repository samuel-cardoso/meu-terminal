import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { AppCommand } from '@shared/commands'
import type { Project, ProjectGroup } from '@shared/projects'
import { useMessages } from '@renderer/i18n/use-messages'
import { paletteSections, type PaletteItem } from './palette-items'
import styles from './CommandPalette.module.css'

interface CommandPaletteProps {
  projects: readonly Project[]
  groups: readonly ProjectGroup[]
  homeDir: string
  /** The project on screen; its files can be opened from here. */
  active: Project | null
  files: readonly string[]
  /** The commands that make sense right now. */
  commands: readonly AppCommand[]
  isMac: boolean
  onPickProject: (projectId: string | null) => void
  onOpenFile: (path: string) => void
  onRunCommand: (command: AppCommand) => void
  onClose: () => void
}

const itemKey = (item: PaletteItem): string =>
  item.kind === 'project'
    ? `p:${item.id ?? '~'}`
    : item.kind === 'file'
      ? `f:${item.path}`
      : `c:${item.command}`

/**
 * ⌘K: one search for projects, the files of the project on screen and
 * every command, each with its shortcut. Follows the ARIA combobox
 * pattern, with a listbox popup split into groups.
 */
export function CommandPalette({
  projects,
  groups,
  homeDir,
  active,
  files,
  commands,
  isMac,
  onPickProject,
  onOpenFile,
  onRunCommand,
  onClose
}: CommandPaletteProps) {
  const t = useMessages()
  const ref = useRef<HTMLDialogElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputId = useId()
  const listId = useId()
  const hintId = useId()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const sections = paletteSections({
    query,
    projects,
    groups,
    homeDir,
    active,
    files,
    commands,
    isMac,
    t
  })
  const items = sections.flatMap((section) => section.items)
  const selected = Math.min(index, Math.max(items.length - 1, 0))
  const optionId = (position: number): string => `${listId}-${String(position)}`

  // Keep the highlighted row in view as the arrow keys move it.
  useEffect(() => {
    const row = listRef.current?.querySelector('[aria-selected="true"]')
    if (row instanceof HTMLElement) row.scrollIntoView({ block: 'nearest' })
  }, [selected, query])

  const pick = (item: PaletteItem | undefined): void => {
    if (!item) return
    if (item.kind === 'project') onPickProject(item.id)
    else if (item.kind === 'file') onOpenFile(item.path)
    else onRunCommand(item.command)
  }

  // Each option's place in the whole list, for the arrow keys.
  const offsets = sections.map((_, at) =>
    sections.slice(0, at).reduce((sum, section) => sum + section.items.length, 0)
  )
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label={t.paletteLabel}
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
            {t.paletteLabel}
          </label>
          <input
            id={inputId}
            className={styles.input}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-describedby={hintId}
            aria-activedescendant={items.length > 0 ? optionId(selected) : undefined}
            placeholder={t.palettePlaceholder}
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
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={t.paletteLabel}
          className={styles.list}
        >
          {sections.map((section, sectionAt) => {
            const headingId = `${listId}-${section.kind}`
            return (
              <div key={section.kind} role="group" aria-labelledby={headingId}>
                <div id={headingId} role="presentation" className={styles.heading}>
                  {section.title}
                </div>
                {section.items.map((item, itemAt) => {
                  const at = (offsets[sectionAt] ?? 0) + itemAt
                  return (
                    <div
                      key={itemKey(item)}
                      id={optionId(at)}
                      role="option"
                      aria-selected={at === selected}
                      aria-current={
                        item.kind === 'project' && item.id === (active?.id ?? null)
                          ? 'true'
                          : undefined
                      }
                      className={styles.option}
                      data-kind={item.kind}
                      style={{ '--row-color': item.color } as CSSProperties}
                      onMouseMove={() => {
                        if (at !== selected) setIndex(at)
                      }}
                      onClick={() => {
                        pick(item)
                      }}
                    >
                      <span aria-hidden="true" className={styles.dot} />
                      <span className={styles.name}>{item.label}</span>
                      {item.hint !== '' &&
                        (item.kind === 'command' ? (
                          <kbd className={styles.keys}>{item.hint}</kbd>
                        ) : (
                          <span className={styles.hint}>{item.hint}</span>
                        ))}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
        {items.length === 0 && <p className={styles.none}>{t.paletteNone}</p>}
        <p id={hintId} className={styles.footer}>
          {t.paletteHint}
        </p>
      </div>
    </dialog>
  )
}

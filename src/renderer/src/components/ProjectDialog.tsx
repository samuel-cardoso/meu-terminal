import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react'
import { cleanName, displayPath, type Project, type ProjectGroup } from '@shared/projects'
import { parseServerCommand } from '@shared/server'
import { PROJECT_COLORS, type ProjectColor } from '@shared/theme/tokens'
import { useMessages } from '@renderer/i18n/use-messages'
import styles from './ProjectDialog.module.css'

const NEW_GROUP = '__new__'

export interface ProjectDialogResult {
  name: string
  color: ProjectColor
  /** An existing group's id, or null. */
  groupId: string | null
  /** Set when the user typed a new group's name. */
  newGroupName: string | null
  /** The dev server command, or null for none. */
  serverCommand: string | null
}

interface ProjectDialogProps {
  /** Adding a folder, or editing a project already in the list. */
  mode: 'add' | 'edit'
  path: string
  homeDir: string
  initial: Pick<Project, 'name' | 'color' | 'groupId'> & { serverCommand?: string | undefined }
  groups: readonly ProjectGroup[]
  /** Open terminals that would close if the project is removed. */
  openTerminals?: number
  onSubmit: (result: ProjectDialogResult) => void
  onRemove?: () => void
  onClose: () => void
}

/**
 * Add or edit a project: name, color and group. A native modal <dialog>,
 * so focus stays inside and Escape closes it.
 */
export function ProjectDialog({
  mode,
  path,
  homeDir,
  initial,
  groups,
  openTerminals = 0,
  onSubmit,
  onRemove,
  onClose
}: ProjectDialogProps) {
  const t = useMessages()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const nameId = useId()
  const groupId = useId()
  const newGroupId = useId()
  const errorId = useId()
  const commandId = useId()
  const commandHintId = useId()
  const commandErrorId = useId()
  const [name, setName] = useState(initial.name)
  const [color, setColor] = useState<ProjectColor>(initial.color)
  const [group, setGroup] = useState<string>(initial.groupId ?? '')
  const [newGroup, setNewGroup] = useState('')
  const [error, setError] = useState(false)
  const [command, setCommand] = useState(initial.serverCommand ?? '')
  const [commandError, setCommandError] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const clean = cleanName(name)
    if (!clean) {
      setError(true)
      document.getElementById(nameId)?.focus()
      return
    }
    const serverCommand = command.trim() === '' ? null : parseServerCommand(command)
    if (command.trim() !== '' && !serverCommand) {
      setCommandError(true)
      document.getElementById(commandId)?.focus()
      return
    }
    const creating = group === NEW_GROUP
    const newGroupName = creating ? cleanName(newGroup) : null
    onSubmit({
      name: clean,
      color,
      groupId: creating || group === '' ? null : group,
      newGroupName,
      serverCommand
    })
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <form className={styles.form} onSubmit={submit} noValidate>
        <h2 id={titleId} className={styles.title}>
          {mode === 'add' ? t.newProjectTitle : t.editProjectTitle}
        </h2>

        <div className={styles.field}>
          <span className={styles.label}>{t.folderLabel}</span>
          <span className={styles.path} title={path}>
            {displayPath(path, homeDir)}
          </span>
        </div>

        <div className={styles.field}>
          <label htmlFor={nameId} className={styles.label}>
            {t.nameLabel}
          </label>
          <input
            id={nameId}
            className={styles.input}
            value={name}
            maxLength={80}
            required
            autoFocus
            spellCheck={false}
            aria-invalid={error}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setName(event.target.value)
              setError(false)
            }}
          />
          {error && (
            <span id={errorId} className={styles.error}>
              {t.nameRequired}
            </span>
          )}
        </div>

        <fieldset className={styles.colors}>
          <legend className={styles.label}>{t.colorLabel}</legend>
          <div className={styles.swatches}>
            {PROJECT_COLORS.map((option) => (
              <label key={option} className={styles.swatch} title={t.colorNames[option]}>
                <input
                  type="radio"
                  name="project-color"
                  value={option}
                  className="visually-hidden"
                  checked={color === option}
                  onChange={() => {
                    setColor(option)
                  }}
                />
                <span
                  aria-hidden="true"
                  className={styles.dot}
                  style={{ background: `var(--project-${option})` }}
                />
                <span className="visually-hidden">{t.colorNames[option]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className={styles.field}>
          <label htmlFor={groupId} className={styles.label}>
            {t.groupLabel}
          </label>
          <select
            id={groupId}
            className={styles.input}
            value={group}
            onChange={(event) => {
              setGroup(event.target.value)
            }}
          >
            <option value="">{t.noGroup}</option>
            {groups.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
            <option value={NEW_GROUP}>{t.newGroupOption}</option>
          </select>
          {group === NEW_GROUP && (
            <>
              <label htmlFor={newGroupId} className="visually-hidden">
                {t.newGroupName}
              </label>
              <input
                id={newGroupId}
                className={styles.input}
                placeholder={t.newGroupName}
                value={newGroup}
                maxLength={80}
                autoFocus
                spellCheck={false}
                onChange={(event) => {
                  setNewGroup(event.target.value)
                }}
              />
            </>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor={commandId} className={styles.label}>
            {t.serverCommandLabel}
          </label>
          <input
            id={commandId}
            className={styles.input}
            value={command}
            placeholder={t.serverCommandPlaceholder}
            maxLength={500}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-invalid={commandError}
            aria-describedby={commandError ? `${commandErrorId} ${commandHintId}` : commandHintId}
            onChange={(event) => {
              setCommand(event.target.value)
              setCommandError(false)
            }}
          />
          <span id={commandHintId} className={styles.note}>
            {t.serverCommandHint}
          </span>
          {commandError && (
            <span id={commandErrorId} className={styles.error}>
              {t.serverCommandInvalid}
            </span>
          )}
        </div>

        {mode === 'edit' && onRemove && (
          <div className={styles.remove}>
            <button type="button" className={styles.danger} onClick={onRemove}>
              {t.removeProject}
            </button>
            <span className={styles.note}>{t.removeNote(openTerminals)}</span>
          </div>
        )}

        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className={styles.primary}>
            {mode === 'add' ? t.addAction : t.saveAction}
          </button>
        </div>
      </form>
    </dialog>
  )
}

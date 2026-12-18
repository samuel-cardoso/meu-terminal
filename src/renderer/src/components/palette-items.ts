import { COMMAND_KEYS, shortcutLabel, type AppCommand } from '@shared/commands'
import { displayPath, type Project, type ProjectGroup } from '@shared/projects'
import type { Messages } from '@renderer/i18n/messages'
import { matchesQuery, normalize } from '@renderer/state/projects'

export type PaletteItem =
  | { kind: 'project'; id: string | null; label: string; hint: string; color: string }
  | { kind: 'file'; path: string; label: string; hint: string; color: string }
  | { kind: 'command'; command: AppCommand; label: string; hint: string; color: string }

export interface PaletteSection {
  kind: PaletteItem['kind']
  title: string
  items: PaletteItem[]
}

export interface PaletteSources {
  query: string
  projects: readonly Project[]
  groups: readonly ProjectGroup[]
  homeDir: string
  /** The project on screen, whose files can be opened; null is the home folder. */
  active: Project | null
  /** That project's files, relative to its folder. */
  files: readonly string[]
  /** The commands that make sense right now, in menu order. */
  commands: readonly AppCommand[]
  isMac: boolean
  t: Messages
}

/** The most files the palette lists at once; typing more narrows them. */
export const PALETTE_FILE_LIMIT = 20

const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
const dirName = (path: string): string => {
  const slash = path.lastIndexOf('/')
  return slash === -1 ? '' : path.slice(0, slash)
}

/**
 * What ⌘K lists for a query: projects, the files of the project on screen
 * and every command with its shortcut. A query that starts with ">" lists
 * only commands; files show once something is typed.
 */
export function paletteSections(sources: PaletteSources): PaletteSection[] {
  const { t, query } = sources
  const commandsOnly = query.trimStart().startsWith('>')
  const text = commandsOnly ? query.trimStart().slice(1) : query
  const needle = normalize(text.trim())
  const accent = 'var(--color-accent)'
  const projectColor = sources.active ? `var(--project-${sources.active.color})` : accent

  const groupName = (id: string | null): string | undefined =>
    sources.groups.find((group) => group.id === id)?.name

  const projects: PaletteItem[] = commandsOnly
    ? []
    : [
        ...(normalize(t.homeFolder).includes(needle) || text.trim() === '~'
          ? [{ kind: 'project' as const, id: null, label: t.homeFolder, hint: '~', color: accent }]
          : []),
        ...sources.projects
          .filter((project) => matchesQuery(project, text))
          .map((project) => ({
            kind: 'project' as const,
            id: project.id,
            label: project.name,
            hint: groupName(project.groupId) ?? displayPath(project.path, sources.homeDir),
            color: `var(--project-${project.color})`
          }))
      ]

  const files: PaletteItem[] =
    commandsOnly || needle === '' || sources.active === null
      ? []
      : sources.files
          .filter((path) => normalize(path).includes(needle))
          // Names that match come before paths that only match in a folder.
          .sort(
            (a, b) =>
              Number(!normalize(baseName(a)).includes(needle)) -
              Number(!normalize(baseName(b)).includes(needle))
          )
          .slice(0, PALETTE_FILE_LIMIT)
          .map((path) => ({
            kind: 'file' as const,
            path,
            label: baseName(path),
            hint: dirName(path),
            color: projectColor
          }))

  const commands: PaletteItem[] = sources.commands
    .filter((command) => normalize(t.commandNames[command]).includes(needle))
    .map((command) => {
      const keys = COMMAND_KEYS[command]
      return {
        kind: 'command' as const,
        command,
        label: t.commandNames[command],
        hint: keys === undefined ? '' : shortcutLabel(keys, sources.isMac),
        color: projectColor
      }
    })

  return [
    { kind: 'project' as const, title: t.paletteProjects, items: projects },
    { kind: 'file' as const, title: t.paletteFiles, items: files },
    { kind: 'command' as const, title: t.paletteCommands, items: commands }
  ].filter((section) => section.items.length > 0)
}

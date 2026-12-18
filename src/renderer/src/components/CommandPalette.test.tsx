import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppCommand } from '@shared/commands'
import { installFakeApi } from '@renderer/test/fake-api'
import { CommandPalette } from './CommandPalette'

const projects = [
  {
    id: 'a',
    name: 'aurora-api',
    path: '/Users/ana/code/aurora-api',
    color: 'teal' as const,
    groupId: null
  },
  {
    id: 'b',
    name: 'nebula-web',
    path: '/Users/ana/code/nebula-web',
    color: 'purple' as const,
    groupId: 'g'
  }
]

const commands: AppCommand[] = ['tabs.new', 'session.save', 'view.agents']

function setup({ active = null as (typeof projects)[number] | null, isMac = true } = {}) {
  const onPickProject = vi.fn()
  const onOpenFile = vi.fn()
  const onRunCommand = vi.fn()
  const onClose = vi.fn()
  render(
    <CommandPalette
      projects={projects}
      groups={[{ id: 'g', name: 'Nebula', collapsed: false }]}
      homeDir="/Users/ana"
      active={active}
      files={['README.md', 'src/server.ts', 'src/routes/users.ts', 'docs/server-notes.md']}
      commands={commands}
      isMac={isMac}
      onPickProject={onPickProject}
      onOpenFile={onOpenFile}
      onRunCommand={onRunCommand}
      onClose={onClose}
    />
  )
  return { onPickProject, onOpenFile, onRunCommand, onClose }
}

describe('CommandPalette', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('lists projects, then commands with their shortcuts', () => {
    setup()
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(6)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Nebula')).toBeVisible()
    const commandGroup = screen.getByRole('group', { name: 'Commands' })
    expect(within(commandGroup).getByRole('option', { name: /Save session/ })).toHaveTextContent(
      '⌥⌘S'
    )
  })

  it('spells shortcuts out off the Mac', () => {
    setup({ isMac: false })
    expect(screen.getByRole('option', { name: /Save session/ })).toHaveTextContent('Ctrl+Alt+S')
  })

  it('filters projects as you type and picks with Enter', async () => {
    const { onPickProject } = setup()
    const input = screen.getByRole('combobox', { name: 'Commands and projects' })
    await userEvent.type(input, 'neb')
    expect(screen.getAllByRole('option')).toHaveLength(1)
    await userEvent.keyboard('{Enter}')
    expect(onPickProject).toHaveBeenCalledWith('b')
  })

  it('finds the files of the project on screen, names first', async () => {
    const { onOpenFile } = setup({ active: projects[0] ?? null })
    await userEvent.type(screen.getByRole('combobox'), 'server')
    const group = screen.getByRole('group', { name: 'Files' })
    const options = within(group).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'server.tssrc',
      'server-notes.mddocs'
    ])
    const [first] = options
    if (!first) throw new Error('No file found')
    await userEvent.click(first)
    expect(onOpenFile).toHaveBeenCalledWith('src/server.ts')
  })

  it('shows only commands after ">"', async () => {
    const { onRunCommand } = setup({ active: projects[0] ?? null })
    await userEvent.type(screen.getByRole('combobox'), '>agents')
    expect(screen.getAllByRole('option')).toHaveLength(1)
    await userEvent.keyboard('{Enter}')
    expect(onRunCommand).toHaveBeenCalledWith('view.agents')
  })

  it('moves with the arrow keys', async () => {
    const { onPickProject } = setup()
    screen.getByRole('combobox').focus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onPickProject).toHaveBeenCalledWith('b')
  })

  it('says when nothing matches', async () => {
    setup()
    await userEvent.type(screen.getByRole('combobox'), 'zzz')
    expect(screen.getByText('Nothing found.')).toBeVisible()
  })
})

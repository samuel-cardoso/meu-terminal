import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_PROJECTS } from '@shared/projects'
import { createProjectsStore } from '@renderer/state/projects'
import { createTerminalsStore } from '@renderer/state/terminals'
import { installFakeApi } from '@renderer/test/fake-api'
import { Sidebar } from './Sidebar'

function setup(running: string[] = [], { withAgents = false }: { withAgents?: boolean } = {}) {
  const projects = createProjectsStore({ ...EMPTY_PROJECTS }, '/Users/ana')
  const terminals = createTerminalsStore()
  const group = projects.getState().addGroup('Nebula')
  const aurora = projects.getState().addProject({
    path: '/Users/ana/code/aurora-api',
    name: 'aurora-api',
    color: 'teal',
    groupId: null
  })
  projects.getState().addProject({
    path: '/Users/ana/code/nebula-web',
    name: 'nebula-web',
    color: 'purple',
    groupId: group
  })
  const onAdd = vi.fn()
  const onEdit = vi.fn()
  const onEditHome = vi.fn()
  act(() => {
    terminals.getState().showProject(null)
  })
  const onOpenTeam = vi.fn()
  const runningServers = new Set(running.map((name) => (name === 'aurora' ? (aurora ?? '') : name)))
  render(
    <Sidebar
      projects={projects}
      terminals={terminals}
      onAdd={onAdd}
      onEdit={onEdit}
      onEditHome={onEditHome}
      runningServers={runningServers}
      agentsWaiting={new Map(withAgents && aurora ? [[aurora, 1]] : [])}
      agentsByGroup={new Map(withAgents && group ? [[group, { agents: 2, waiting: 1 }]] : [])}
      onOpenTeam={onOpenTeam}
    />
  )
  return { projects, terminals, aurora, group, onAdd, onEdit, onEditHome, onOpenTeam }
}

describe('Sidebar', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('marks projects whose server is running', () => {
    setup(['aurora'])
    expect(screen.getByRole('button', { name: /^aurora-api, server running/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /^nebula-web/ })).not.toHaveAccessibleName(
      /server running/
    )
  })

  it("shows who waits for you and opens a group's team of agents", async () => {
    const { group, onOpenTeam } = setup([], { withAgents: true })
    expect(
      screen.getByRole('button', { name: /^aurora-api, 1 agent waiting for you/ })
    ).toBeVisible()
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Agents of the Nebula team, 1 agent waiting for you'
      })
    )
    expect(onOpenTeam).toHaveBeenCalledWith(group)
  })

  it('lists the home folder, the projects and their groups', () => {
    setup()
    const nav = screen.getByRole('navigation', { name: 'Projects' })
    expect(within(nav).getByRole('button', { name: /^Home folder/ })).toHaveAttribute(
      'aria-current',
      'page'
    )
    expect(
      within(nav).getByRole('button', { name: /aurora-api.*~\/code\/aurora-api/ })
    ).toBeVisible()
    expect(within(nav).getByRole('button', { name: /Nebula/ })).toHaveAttribute(
      'aria-expanded',
      'true'
    )
    expect(within(nav).getByText('1 terminal')).toBeVisible()
  })

  it('switches project on click and offers the way back', async () => {
    const { projects, aurora } = setup()
    await userEvent.click(screen.getByRole('button', { name: /^aurora-api/ }))
    expect(projects.getState().activeId).toBe(aurora)
    await userEvent.click(screen.getByRole('button', { name: /Back to Home folder/ }))
    expect(projects.getState().activeId).toBeNull()
  })

  it('collapses a group', async () => {
    setup()
    const group = screen.getByRole('button', { name: /Nebula/ })
    await userEvent.click(group)
    expect(group).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: /^nebula-web/ })).toBeNull()
  })

  it('filters by name and says when nothing matches', async () => {
    setup()
    const filter = screen.getByRole('searchbox', { name: 'Filter projects' })
    await userEvent.type(filter, 'nebula-w')
    expect(screen.queryByRole('button', { name: /^aurora-api/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^nebula-web/ })).toBeVisible()
    await userEvent.clear(filter)
    await userEvent.type(filter, 'zzz')
    expect(screen.getByText('No project with that name.')).toBeVisible()
  })

  it('opens the add and edit actions', async () => {
    const { onAdd, onEdit, aurora } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Add project' }))
    expect(onAdd).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Edit aurora-api' }))
    expect(onEdit).toHaveBeenCalledWith(aurora)
  })

  it('lets the home folder leave the list like a project', async () => {
    const { projects, onEditHome } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Edit Home folder' }))
    expect(onEditHome).toHaveBeenCalledOnce()
    act(() => {
      projects.getState().hideHome()
    })
    expect(screen.queryByRole('button', { name: /^Home folder/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^aurora-api/ })).toHaveAttribute(
      'aria-current',
      'page'
    )
  })
})

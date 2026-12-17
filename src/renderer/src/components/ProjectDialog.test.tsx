import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeApi } from '@renderer/test/fake-api'
import { ProjectDialog } from './ProjectDialog'

const groups = [{ id: 'g1', name: 'Orbit', collapsed: false }]

function setup(mode: 'add' | 'edit' = 'add') {
  const onSubmit = vi.fn()
  const onRemove = vi.fn()
  const onClose = vi.fn()
  render(
    <ProjectDialog
      mode={mode}
      path="/Users/ana/code/orbit-cli"
      homeDir="/Users/ana"
      initial={{ name: 'orbit-cli', color: 'blue', groupId: null }}
      groups={groups}
      openTerminals={2}
      onSubmit={onSubmit}
      onRemove={onRemove}
      onClose={onClose}
    />
  )
  return { onSubmit, onRemove, onClose }
}

describe('ProjectDialog', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('adds a project with a name, a color and a group', async () => {
    const { onSubmit } = setup()
    expect(screen.getByRole('dialog', { name: 'New project' })).toBeVisible()
    expect(screen.getByText('~/code/orbit-cli')).toBeVisible()
    const name = screen.getByRole('textbox', { name: 'Name' })
    await userEvent.clear(name)
    await userEvent.type(name, 'Orbit CLI')
    await userEvent.click(screen.getByRole('radio', { name: 'Orange' }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'Orbit')
    await userEvent.click(screen.getByRole('button', { name: 'Add project' }))
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Orbit CLI',
      color: 'orange',
      groupId: 'g1',
      newGroupName: null,
      serverCommand: null
    })
  })

  it('keeps a server command on one line', async () => {
    const { onSubmit } = setup()
    const field = screen.getByRole('textbox', { name: 'Server command' })
    await userEvent.type(field, '  pnpm dev ')
    await userEvent.click(screen.getByRole('button', { name: 'Add project' }))
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ serverCommand: 'pnpm dev' })
    )
    await userEvent.clear(field)
    await userEvent.type(field, 'x'.repeat(10))
    field.setAttribute('maxlength', '600')
    await userEvent.type(field, 'y'.repeat(495))
    onSubmit.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Add project' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Use one line of up to 500 characters.')).toBeVisible()
  })

  it('creates a new group by name', async () => {
    const { onSubmit } = setup()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'New group…')
    await userEvent.type(screen.getByRole('textbox', { name: 'Name of the new group' }), 'Tools')
    await userEvent.click(screen.getByRole('button', { name: 'Add project' }))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: null, newGroupName: 'Tools' })
    )
  })

  it('asks for a name instead of saving an empty one', async () => {
    const { onSubmit } = setup()
    await userEvent.clear(screen.getByRole('textbox', { name: 'Name' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add project' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription(
      'Give the project a name.'
    )
  })

  it('can remove a project while editing and says what happens', async () => {
    const { onRemove, onClose } = setup('edit')
    expect(screen.getByText(/Its 2 open terminals will close/)).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Remove from list' }))
    expect(onRemove).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
  })
})

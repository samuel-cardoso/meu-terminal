import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeApi } from '@renderer/test/fake-api'
import { QuickSwitcher } from './QuickSwitcher'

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

function setup() {
  const onPick = vi.fn()
  const onClose = vi.fn()
  render(
    <QuickSwitcher
      projects={projects}
      groups={[{ id: 'g', name: 'Nebula', collapsed: false }]}
      homeDir="/Users/ana"
      activeId={null}
      onPick={onPick}
      onClose={onClose}
    />
  )
  return { onPick, onClose }
}

describe('QuickSwitcher', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('lists every project with the first one highlighted', () => {
    setup()
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(3)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Nebula')).toBeVisible()
  })

  it('filters as you type and picks with Enter', async () => {
    const { onPick } = setup()
    const input = screen.getByRole('combobox', { name: 'Go to project' })
    await userEvent.type(input, 'neb')
    expect(screen.getAllByRole('option')).toHaveLength(1)
    await userEvent.keyboard('{Enter}')
    expect(onPick).toHaveBeenCalledWith('b')
  })

  it('moves with the arrow keys', async () => {
    const { onPick } = setup()
    screen.getByRole('combobox').focus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onPick).toHaveBeenCalledWith('b')
  })

  it('says when nothing matches', async () => {
    setup()
    await userEvent.type(screen.getByRole('combobox'), 'zzz')
    expect(screen.getByText('Nothing found.')).toBeVisible()
  })
})

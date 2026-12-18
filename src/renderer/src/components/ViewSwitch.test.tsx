import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ViewSwitch } from './ViewSwitch'

it('marks the chosen view and switches to another', async () => {
  const onChange = vi.fn()
  render(<ViewSwitch view="terminal" serverUp onChange={onChange} />)
  expect(screen.getByRole('button', { name: 'Terminal' })).toHaveAttribute('aria-pressed', 'true')
  const server = screen.getByRole('button', { name: /Server/ })
  expect(server).toHaveAccessibleName('Server, server running')
  await userEvent.click(screen.getByRole('button', { name: 'Split' }))
  expect(onChange).toHaveBeenCalledWith('split')
})

it('counts the agents waiting for you on the Agents button', () => {
  render(<ViewSwitch view="agents" serverUp={false} agentsWaiting={2} onChange={vi.fn()} />)
  expect(screen.getByRole('button', { name: 'Agents, 2 agents waiting for you' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
})

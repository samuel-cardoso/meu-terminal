import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeApi } from '@renderer/test/fake-api'
import { SessionBox } from './SessionBox'
import type { SessionStatus } from '@renderer/state/use-session'

const savedAt = new Date(2026, 11, 18, 9, 41).getTime()
const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(
  savedAt
)

function setup(status: SessionStatus, restore = true) {
  const onSave = vi.fn()
  const onRestoreChange = vi.fn()
  render(
    <SessionBox
      status={status}
      savedAt={status === 'none' ? null : savedAt}
      restore={restore}
      shortcut="⌥⌘S"
      onSave={onSave}
      onRestoreChange={onRestoreChange}
    />
  )
  return { onSave, onRestoreChange }
}

describe('SessionBox', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('says when the session was never saved', () => {
    setup('none')
    expect(screen.getByRole('status')).toHaveTextContent('Not saved yet')
  })

  it('shows when it was saved', () => {
    setup('saved')
    expect(screen.getByRole('status')).toHaveTextContent(`✓ Saved at ${time}`)
  })

  it('warns when things changed since the save', () => {
    setup('changed')
    expect(screen.getByRole('status')).toHaveTextContent(`● Changed since ${time}`)
    expect(screen.getByRole('button', { name: /Save session/ })).toHaveAttribute(
      'data-changed',
      'true'
    )
  })

  it('saves and turns "Open like this" off and on', async () => {
    const { onSave, onRestoreChange } = setup('saved')
    await userEvent.click(screen.getByRole('button', { name: /Save session/ }))
    expect(onSave).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Open like this' }))
    expect(onRestoreChange).toHaveBeenCalledWith(false)
  })
})

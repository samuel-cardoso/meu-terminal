import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeApi } from '@renderer/test/fake-api'
import { HomeDialog } from './HomeDialog'

describe('HomeDialog', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('takes the home folder off the list and says how to bring it back', async () => {
    const onRemove = vi.fn()
    const onClose = vi.fn()
    render(<HomeDialog openTerminals={2} onRemove={onRemove} onClose={onClose} />)
    expect(screen.getByRole('dialog', { name: 'Home folder' })).toBeVisible()
    expect(screen.getByText(/2 open terminals will close/)).toHaveTextContent(
      'open Home folder from ⌘K'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Remove from list' }))
    expect(onRemove).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})

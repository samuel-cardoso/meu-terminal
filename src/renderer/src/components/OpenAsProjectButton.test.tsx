import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { OpenAsProjectButton } from './OpenAsProjectButton'

describe('OpenAsProjectButton', () => {
  it('says whether it opens a listed project or adds the folder, and opens on click', async () => {
    const onOpen = vi.fn()
    const { rerender } = render(
      <OpenAsProjectButton folderName="aurora-api" saved={false} onOpen={onOpen} />
    )
    const button = screen.getByRole('button', { name: 'Add aurora-api as a project and open it' })
    expect(button).toHaveTextContent('Open as project')
    await userEvent.click(button)
    expect(onOpen).toHaveBeenCalledOnce()
    rerender(<OpenAsProjectButton folderName="aurora-api" saved onOpen={onOpen} />)
    expect(screen.getByRole('button', { name: 'Open the aurora-api project' })).toBeVisible()
  })
})

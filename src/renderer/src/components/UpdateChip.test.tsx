import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeApi } from '@renderer/test/fake-api'
import type { UpdateState } from '@shared/update'
import { UpdateChip } from './UpdateChip'

const pageUrl = 'https://github.com/samuel-cardoso/meu-terminal/releases/tag/v0.3.0'

function renderChip(state: UpdateState) {
  const handlers = { onDownload: vi.fn(), onRestart: vi.fn(), onOpenPage: vi.fn() }
  const view = render(<UpdateChip state={state} {...handlers} />)
  return { ...handlers, ...view }
}

describe('UpdateChip', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('shows nothing while there’s no new version', () => {
    const { container } = renderChip({ kind: 'none' })
    expect(container).toBeEmptyDOMElement()
  })

  it('downloads the new version with one press', async () => {
    const { onDownload } = renderChip({
      kind: 'available',
      version: '0.3.0',
      pageUrl,
      blocked: null
    })
    const button = screen.getByRole('button', { name: 'Update to 0.3.0' })
    expect(button).toHaveAccessibleDescription(/puts it in place when you restart/)
    await userEvent.click(button)
    expect(onDownload).toHaveBeenCalledOnce()
  })

  it('opens the release page when the app can’t replace itself', async () => {
    const { onDownload, onOpenPage } = renderChip({
      kind: 'available',
      version: '0.3.0',
      pageUrl,
      blocked: 'location'
    })
    const button = screen.getByRole('button', { name: 'Download 0.3.0' })
    expect(button).toHaveAccessibleDescription(/Applications folder/)
    await userEvent.click(button)
    expect(onOpenPage).toHaveBeenCalledOnce()
    expect(onDownload).not.toHaveBeenCalled()
  })

  it('says it’s downloading, with nothing to press', () => {
    renderChip({ kind: 'downloading', version: '0.3.0' })
    expect(screen.getByRole('status')).toHaveTextContent('Downloading 0.3.0…')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('restarts into the new version once it’s ready', async () => {
    const { onRestart } = renderChip({ kind: 'ready', version: '0.3.0' })
    const button = screen.getByRole('button', { name: 'Restart to update' })
    expect(button).toHaveAccessibleDescription(/terminals and servers start again/)
    await userEvent.click(button)
    expect(onRestart).toHaveBeenCalledOnce()
  })

  it('explains a failure and offers to try again or download by hand', async () => {
    const { onDownload, onOpenPage } = renderChip({
      kind: 'failed',
      version: '0.3.0',
      pageUrl,
      reason: 'checksum'
    })
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Couldn’t update to 0\.3\.0.*didn’t match the release/
    )
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onDownload).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Open the release page' }))
    expect(onOpenPage).toHaveBeenCalledOnce()
  })
})

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusBar } from './StatusBar'

describe('StatusBar', () => {
  it('shows where the cursor is and that the file is saved', () => {
    render(
      <StatusBar
        files={undefined}
        editor={{ line: 12, column: 4, save: 'saved', origin: null, preview: null }}
      />
    )
    expect(screen.getByText('Ln 12, Col 4')).toBeInTheDocument()
    expect(screen.getByText('Saved automatically')).toBeInTheDocument()
  })

  it('speaks up when a save fails', () => {
    render(
      <StatusBar
        files={undefined}
        editor={{ line: 1, column: 1, save: 'failed', origin: null, preview: null }}
      />
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save')
  })

  it('leaves the editor out for terminals', () => {
    render(<StatusBar files={undefined} />)
    expect(screen.queryByText(/^Ln /)).not.toBeInTheDocument()
  })

  it('keeps only the branch on the left, without the project or its folder', () => {
    render(
      <StatusBar
        files={{
          projectId: 'p-aurora',
          files: ['a.ts'],
          changes: [{ path: 'a.ts', kind: 'modified', added: 1, removed: 0 }],
          branch: 'main',
          git: true,
          truncated: false
        }}
      />
    )
    const footer = screen.getByRole('contentinfo')
    expect(footer).toHaveTextContent('main')
    expect(footer).not.toHaveTextContent(/changed/)
  })
})

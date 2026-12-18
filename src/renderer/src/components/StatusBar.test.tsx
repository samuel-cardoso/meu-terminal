import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusBar } from './StatusBar'

describe('StatusBar', () => {
  it('shows where the cursor is and that the file is saved', () => {
    render(
      <StatusBar
        name="aurora-api"
        path="~/code/aurora-api"
        files={undefined}
        editor={{ mode: 'code', line: 12, column: 4, save: 'saved', origin: null }}
      />
    )
    expect(screen.getByText('Ln 12, Col 4')).toBeInTheDocument()
    expect(screen.getByText('Saved automatically')).toBeInTheDocument()
  })

  it('speaks up when a save fails', () => {
    render(
      <StatusBar
        name="aurora-api"
        path="~/code/aurora-api"
        files={undefined}
        editor={{ mode: 'code', line: 1, column: 1, save: 'failed', origin: null }}
      />
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save')
  })

  it('leaves the editor out for terminals', () => {
    render(<StatusBar name="aurora-api" path="~/code/aurora-api" files={undefined} />)
    expect(screen.queryByText(/^Ln /)).not.toBeInTheDocument()
  })
})

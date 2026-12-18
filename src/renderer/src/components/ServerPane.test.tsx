import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '@shared/projects'
import type { ServerRun } from '@renderer/state/servers'
import { installFakeApi } from '@renderer/test/fake-api'
import { ServerPane, type ServerPaneProps } from './ServerPane'

vi.mock('@renderer/terminal/TerminalView', () => ({
  TerminalView: ({ label }: { label: string }) => <div role="region" aria-label={label} />
}))

const project: Project = {
  id: 'p1',
  name: 'nebula-web',
  path: '/code/nebula-web',
  color: 'purple',
  groupId: null
}

function setup(props: Partial<ServerPaneProps> = {}) {
  const handlers = {
    onStart: vi.fn(),
    onStop: vi.fn(),
    onRestart: vi.fn(),
    onEdit: vi.fn(),
    onStarted: vi.fn(),
    onOutput: vi.fn(),
    onExited: vi.fn(),
    onFailed: vi.fn()
  }
  render(
    <ServerPane
      project={project}
      server={undefined}
      active
      theme="dark"
      fontSize={15}
      {...handlers}
      {...props}
    />
  )
  return handlers
}

const running: ServerRun = {
  run: 1,
  status: 'running',
  ptyId: 'pty-1',
  url: 'http://localhost:5173/',
  exitCode: null,
  tail: ''
}

describe('ServerPane', () => {
  beforeEach(() => {
    installFakeApi({ suggest: 'pnpm dev' })
  })

  it('suggests a command from package.json and starts it', async () => {
    const { onStart } = setup()
    const field = await screen.findByDisplayValue('pnpm dev')
    expect(screen.getByText(/Suggested from package.json/)).toBeVisible()
    await userEvent.clear(field)
    await userEvent.type(field, 'pnpm dev --port 4000')
    await userEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(onStart).toHaveBeenCalledWith('pnpm dev --port 4000')
  })

  it('starts a saved command and opens it for editing', async () => {
    const { onStart, onEdit } = setup({ project: { ...project, serverCommand: 'npm run dev' } })
    expect(screen.getByRole('status')).toHaveTextContent('Stopped')
    await userEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(onStart).toHaveBeenCalledWith('npm run dev')
    await userEvent.click(screen.getByRole('button', { name: 'Edit command: npm run dev' }))
    expect(onEdit).toHaveBeenCalledOnce()
  })

  it('shows the address of a running server and stops it', async () => {
    const openExternal = vi.fn<(url: string) => Promise<void>>(() => Promise.resolve())
    installFakeApi().openExternal = openExternal
    const { onStop, onRestart } = setup({
      project: { ...project, serverCommand: 'npm run dev' },
      server: running
    })
    expect(screen.getByRole('status')).toHaveTextContent('Running')
    expect(screen.getByText('http://localhost:5173/', { exact: false })).toBeVisible()
    expect(screen.getByRole('region', { name: 'Server of nebula-web' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await userEvent.click(screen.getByRole('button', { name: 'Restart' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Open http://localhost:5173/ in the browser' })
    )
    expect(onStop).toHaveBeenCalledOnce()
    expect(onRestart).toHaveBeenCalledOnce()
    expect(openExternal).toHaveBeenCalledWith('http://localhost:5173/')
  })
})

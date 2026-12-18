import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { FileChange, FileContent, FilesTouched } from '@shared/files'
import { createCodeStore, viewOfCode } from '@renderer/state/code'
import { CodeTab, type CodeFilesApi } from './CodeTab'

// Monaco needs a real browser; the pane is checked by the end-to-end tests.
vi.mock('@renderer/code/EditorPane', () => ({
  default: (props: { label: string; original: string | null }) => (
    <div data-testid="editor" data-original={props.original ?? 'as opened'}>
      {props.label}
    </div>
  )
}))

function fakeApi(content: FileContent = { kind: 'text', content: 'export {}\n', mtimeMs: 1 }) {
  let touched: ((event: FilesTouched) => void) | null = null
  const api = {
    read: vi.fn(() => Promise.resolve(content)),
    write: vi.fn(() => Promise.resolve({ ok: true as const, mtimeMs: 2 })),
    original: vi.fn((): Promise<string | null> => Promise.resolve('export const old = 1\n')),
    onTouched: vi.fn((listener: (event: FilesTouched) => void) => {
      touched = listener
      return () => {
        touched = null
      }
    })
  } satisfies CodeFilesApi
  const touch = (event: FilesTouched) => {
    touched?.(event)
  }
  return { api, touch }
}

const modified: FileChange = { path: 'src/orbits.ts', kind: 'modified', added: 3, removed: 1 }

function setup(
  options: {
    change?: FileChange
    content?: FileContent
    path?: string
    original?: string | null
  } = {}
) {
  const code = createCodeStore()
  const { api, touch } = fakeApi(options.content)
  if (options.original !== undefined) api.original.mockResolvedValue(options.original)
  const onLayoutChange = vi.fn()
  const onBackToAgents = vi.fn()
  render(
    <CodeTab
      tabKey="t1"
      projectId="p-aurora"
      path={options.path ?? 'src/orbits.ts'}
      active
      theme="dark"
      fontSize={16}
      cursorColor="#8FB8FF"
      change={options.change}
      layout="unified"
      onLayoutChange={onLayoutChange}
      code={code}
      onBackToAgents={onBackToAgents}
      api={api}
    />
  )
  return { code, api, touch, onLayoutChange, onBackToAgents, user: userEvent.setup() }
}

describe('CodeTab', () => {
  it('shows where the file lives and opens it in the editor', async () => {
    setup()
    const crumbs = screen.getByRole('navigation', { name: 'File path' })
    expect(crumbs).toHaveTextContent('src›orbits.ts')
    expect(screen.getByText('orbits.ts')).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByTestId('editor')).toBeInTheDocument()
    // Nothing changed, so there's no side-by-side switch.
    expect(screen.queryByRole('button', { name: 'Side by side' })).not.toBeInTheDocument()
  })

  it('says which agent changed the file and goes back to the agents', async () => {
    const { code, onBackToAgents, user } = setup({ change: modified })
    expect(screen.queryByRole('button', { name: 'Back to the agents' })).not.toBeInTheDocument()
    act(() => {
      code.getState().setOrigin('t1', { agent: 'Claude Code', team: null })
    })
    expect(screen.getByText('by Claude Code')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to the agents' }))
    expect(onBackToAgents).toHaveBeenCalledWith({ agent: 'Claude Code', team: null })
  })

  it('compares a changed file with the last commit right in the editor', async () => {
    const { user, api, onLayoutChange } = setup({ change: modified })
    expect(screen.getByText('3 lines added, 1 removed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Changes' })).toBeNull()

    const editor = await screen.findByTestId('editor')
    await waitFor(() => {
      expect(editor).toHaveAttribute('data-original', 'export const old = 1\n')
    })
    expect(api.original).toHaveBeenCalledWith('p-aurora', 'src/orbits.ts')

    const sideBySide = screen.getByRole('button', { name: 'Side by side' })
    expect(sideBySide).toHaveAttribute('aria-pressed', 'false')
    await user.click(sideBySide)
    expect(onLayoutChange).toHaveBeenCalledWith('split')
  })

  it('shows a new file in full as added', async () => {
    setup({ change: { ...modified, kind: 'added' }, original: null })
    await waitFor(() => {
      expect(screen.getByTestId('editor')).toHaveAttribute('data-original', '')
    })
  })

  it('compares a file git ignores with the text it opened with', async () => {
    setup({ original: null })
    expect(await screen.findByTestId('editor')).toHaveAttribute('data-original', 'as opened')
    expect(screen.queryByRole('button', { name: 'Side by side' })).toBeNull()
  })

  it('opens a Markdown file as a preview and switches to its text', async () => {
    const { user, code } = setup({
      path: 'docs/guide.md',
      content: { kind: 'text', content: '# Guide\n\n| a | b |\n|---|---|\n| 1 | 2 |\n', mtimeMs: 1 }
    })
    expect(await screen.findByRole('heading', { name: 'Guide' })).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
    const preview = screen.getByRole('button', { name: 'Preview' })
    expect(preview).toHaveAttribute('aria-pressed', 'true')
    await user.click(preview)
    expect(viewOfCode(code.getState(), 't1').preview).toBe(false)
    expect(await screen.findByTestId('editor')).toBeInTheDocument()
  })

  it('says why a file does not open', async () => {
    setup({ content: { kind: 'binary' } })
    expect(await screen.findByText(/isn't text/)).toBeInTheDocument()
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument()
  })

  it('reloads when another program changes the file', async () => {
    const { api, touch } = setup()
    await screen.findByTestId('editor')
    expect(api.read).toHaveBeenCalledTimes(1)
    act(() => {
      touch({ projectId: 'p-aurora', paths: ['src/other.ts'] })
    })
    act(() => {
      touch({ projectId: 'p-aurora', paths: ['src/orbits.ts'] })
    })
    await waitFor(() => {
      expect(api.read).toHaveBeenCalledTimes(2)
    })
  })
})

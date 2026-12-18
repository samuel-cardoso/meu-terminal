import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { FilesSnapshot } from '@shared/files'
import { createFilesStore } from '@renderer/state/files'
import { FilesPanel } from './FilesPanel'

const snapshot: FilesSnapshot = {
  projectId: 'p-aurora',
  files: ['README.md', 'src/app.tsx', 'src/old.ts', 'src/lib/util.ts', 'package.json'],
  changes: [
    { path: 'src/app.tsx', kind: 'modified', added: 4, removed: 2 },
    { path: 'src/old.ts', kind: 'deleted', added: 0, removed: 9 }
  ],
  branch: 'main',
  git: true,
  truncated: false
}

function setup(
  withSnapshot: FilesSnapshot | null = snapshot,
  changedBy?: ReadonlyMap<string, string>
) {
  const store = createFilesStore()
  if (withSnapshot) store.getState().received(withSnapshot)
  const onOpenFile = vi.fn()
  render(
    <FilesPanel
      projectId="p-aurora"
      store={store}
      fontSize={16}
      onOpenFile={onOpenFile}
      changedBy={changedBy}
    />
  )
  return { store, onOpenFile, user: userEvent.setup() }
}

const itemNames = () =>
  screen.getAllByRole('treeitem').map((item) => item.getAttribute('title') ?? '')

describe('FilesPanel', () => {
  it('shows top-level entries, folders first, with change counts', () => {
    setup()
    const tree = screen.getByRole('tree', { name: 'File tree' })
    const items = within(tree).getAllByRole('treeitem')
    expect(items.map((item) => item.getAttribute('title'))).toEqual([
      'src',
      'package.json',
      'README.md'
    ])
    expect(items[0]).toHaveAttribute('aria-expanded', 'false')
    expect(items[0]).toHaveAccessibleName(/2 changed files/)
    expect(screen.getByRole('button', { name: 'Changed · 2' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
  })

  it('opens folders by click and marks changed files with letters and lines', async () => {
    const { user, onOpenFile } = setup()
    await user.click(screen.getByRole('treeitem', { name: /^src/ }))
    expect(itemNames()).toEqual([
      'src',
      'src/lib',
      'src/app.tsx · modified · +4 −2',
      'src/old.ts · deleted · +0 −9',
      'package.json',
      'README.md'
    ])
    const app = screen.getByRole('treeitem', { name: /app\.tsx/ })
    expect(app).toHaveAccessibleName('app.tsx, modified, 4 lines added, 2 removed')
    expect(app).toHaveAttribute('aria-level', '2')
    await user.click(app)
    expect(onOpenFile).toHaveBeenCalledWith('src/app.tsx')
    expect(app).toHaveAttribute('aria-selected', 'true')
  })

  it('filters to changed files and searches', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Changed · 2' }))
    expect(itemNames().map((name) => name.split(' · ')[0])).toEqual([
      'src',
      'src/app.tsx',
      'src/old.ts'
    ])
    await user.click(screen.getByRole('button', { name: 'All' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search files' }), 'util')
    expect(itemNames()).toEqual(['src', 'src/lib', 'src/lib/util.ts'])
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'nothing-here')
    expect(screen.getByRole('status')).toHaveTextContent('No file with that name.')
  })

  it('names the agent that changed a file, beside it only in the changed list', async () => {
    const { user } = setup(snapshot, new Map([['src/app.tsx', 'Claude Code']]))
    await user.click(screen.getByRole('treeitem', { name: /^src/ }))
    const app = screen.getByRole('treeitem', { name: /app\.tsx/ })
    expect(app).toHaveAccessibleName(/by Claude Code/)
    expect(within(app).queryByText('by Claude Code')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Changed · 2' }))
    expect(
      within(screen.getByRole('treeitem', { name: /app\.tsx/ })).getByText('by Claude Code')
    ).toBeInTheDocument()
  })

  it('moves through the tree with the keyboard', async () => {
    const { user, onOpenFile } = setup()
    const src = screen.getByRole('treeitem', { name: /^src/ })
    expect(src).toHaveAttribute('tabindex', '0')
    src.focus()
    await user.keyboard('{ArrowRight}')
    expect(src).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(document.activeElement).toHaveAttribute('title', 'src/app.tsx · modified · +4 −2')
    await user.keyboard('{Enter}')
    expect(onOpenFile).toHaveBeenCalledWith('src/app.tsx')
    await user.keyboard('{ArrowLeft}')
    expect(document.activeElement).toHaveAttribute('title', 'src')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('treeitem', { name: /^src/ })).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard('{End}')
    expect(document.activeElement).toHaveAttribute('title', 'README.md')
  })

  it('opens and closes every folder at once', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Open all folders' }))
    expect(itemNames()).toContain('src/lib/util.ts')
    await user.click(screen.getByRole('button', { name: 'Close all folders' }))
    expect(itemNames()).toHaveLength(3)
  })

  it('says when it is still reading', () => {
    setup(null)
    expect(screen.getByRole('status')).toHaveTextContent('Reading files…')
  })

  it('explains an empty changed list', async () => {
    const { user } = setup({ ...snapshot, changes: [], git: false, branch: null })
    await user.click(screen.getByRole('button', { name: 'Changed · 0' }))
    expect(screen.getByRole('status')).toHaveTextContent('not a git repository')
  })
})

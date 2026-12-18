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
    // The panel keeps only the search above the tree.
    expect(screen.queryByRole('button')).toBeNull()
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

  it('searches files', async () => {
    const { user } = setup()
    await user.type(screen.getByRole('searchbox', { name: 'Search files' }), 'util')
    expect(itemNames()).toEqual(['src', 'src/lib', 'src/lib/util.ts'])
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'nothing-here')
    expect(screen.getByRole('status')).toHaveTextContent('No file with that name.')
  })

  it('names the agent that changed a file beside it', async () => {
    const { user } = setup(snapshot, new Map([['src/app.tsx', 'Claude Code']]))
    await user.click(screen.getByRole('treeitem', { name: /^src/ }))
    const app = screen.getByRole('treeitem', { name: /app\.tsx/ })
    expect(app).toHaveAccessibleName(/by Claude Code/)
    expect(within(app).getByText('by Claude Code')).toBeInTheDocument()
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

  it('can be made wider to read long file names', async () => {
    const store = createFilesStore()
    store.getState().received(snapshot)
    const onWidthChange = vi.fn()
    render(
      <FilesPanel
        projectId="p-aurora"
        store={store}
        fontSize={16}
        onOpenFile={vi.fn()}
        width={300}
        onWidthChange={onWidthChange}
      />
    )
    const handle = screen.getByRole('separator', { name: 'File panel width' })
    const panel = screen.getByRole('complementary', { name: 'Project files' })
    expect(panel.style.width).toBe('300px')
    handle.focus()
    await userEvent.setup().keyboard('{ArrowLeft}')
    expect(onWidthChange).toHaveBeenCalledWith(324)
    expect(panel.style.width).toBe('324px')
  })

  it('says when it is still reading', () => {
    setup(null)
    expect(screen.getByRole('status')).toHaveTextContent('Reading files…')
  })

  it('says when a project has no files', () => {
    setup({ ...snapshot, files: [], changes: [] })
    expect(screen.getByRole('status')).toHaveTextContent('This folder has no files yet.')
  })
})

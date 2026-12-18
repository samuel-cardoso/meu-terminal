import { baseName, type FileChange } from '@shared/files'

export interface TreeFolder {
  kind: 'folder'
  name: string
  /** "" for the project folder itself. */
  path: string
  children: TreeNode[]
  /** Changed files anywhere inside. */
  changes: number
}

export interface TreeFile {
  kind: 'file'
  name: string
  path: string
  change: FileChange | undefined
}

export type TreeNode = TreeFolder | TreeFile

export type FilesMode = 'all' | 'changed'

/** One line of the tree as it shows on screen. */
export interface TreeRow {
  kind: 'folder' | 'file'
  path: string
  name: string
  /** 1 for top-level entries, as aria-level counts. */
  level: number
  /** Position among the shown siblings, from 1. */
  position: number
  siblings: number
  /** The folder holding this entry, "" at the top. */
  parent: string
  open: boolean
  changes: number
  change: FileChange | undefined
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Folders first, then files, each in natural order (file2 before file10). */
function compareNodes(a: TreeNode, b: TreeNode): number {
  if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1
  return collator.compare(a.name, b.name)
}

/** Builds the folder tree from flat paths, with change counts on folders. */
export function buildTree(files: readonly string[], changes: readonly FileChange[]): TreeFolder {
  const root: TreeFolder = { kind: 'folder', name: '', path: '', children: [], changes: 0 }
  const folders = new Map<string, TreeFolder>([['', root]])
  const byPath = new Map(changes.map((change) => [change.path, change]))

  const folderAt = (path: string): TreeFolder => {
    const known = folders.get(path)
    if (known) return known
    const slash = path.lastIndexOf('/')
    const parent = folderAt(slash === -1 ? '' : path.slice(0, slash))
    const folder: TreeFolder = {
      kind: 'folder',
      name: baseName(path),
      path,
      children: [],
      changes: 0
    }
    parent.children.push(folder)
    folders.set(path, folder)
    return folder
  }

  for (const path of files) {
    const slash = path.lastIndexOf('/')
    const parent = folderAt(slash === -1 ? '' : path.slice(0, slash))
    const change = byPath.get(path)
    parent.children.push({ kind: 'file', name: baseName(path), path, change })
    if (change) {
      root.changes++
      for (let folder = parent.path; folder !== '';) {
        const node = folders.get(folder)
        if (node) node.changes++
        const up = folder.lastIndexOf('/')
        folder = up === -1 ? '' : folder.slice(0, up)
      }
    }
  }
  for (const folder of folders.values()) folder.children.sort(compareNodes)
  return root
}

/** Every folder path in the tree, for "open all folders". */
export function folderPaths(root: TreeFolder): string[] {
  const paths: string[] = []
  const walk = (folder: TreeFolder): void => {
    for (const child of folder.children) {
      if (child.kind === 'folder') {
        paths.push(child.path)
        walk(child)
      }
    }
  }
  walk(root)
  return paths
}

export interface RowOptions {
  expanded: ReadonlySet<string>
  mode: FilesMode
  query: string
}

/**
 * The rows to show, in order. With a search or the changed-only filter,
 * only matching files and the folders around them show, all open, so
 * nothing that matches hides behind a closed folder.
 */
export function visibleRows(root: TreeFolder, { expanded, mode, query }: RowOptions): TreeRow[] {
  const needle = query.trim().toLowerCase()
  const filtering = mode === 'changed' || needle !== ''
  const matches = (file: TreeFile): boolean => {
    if (mode === 'changed' && !file.change) return false
    if (needle === '') return true
    // "src/app" searches the path; a plain word searches the file name.
    const haystack = needle.includes('/') ? file.path : file.name
    return haystack.toLowerCase().includes(needle)
  }

  const collect = (folder: TreeFolder, level: number): TreeRow[] => {
    const groups: { row: TreeRow; inner: TreeRow[] }[] = []
    for (const child of folder.children) {
      const base = {
        kind: child.kind,
        path: child.path,
        name: child.name,
        level,
        position: 0,
        siblings: 0,
        parent: folder.path
      }
      if (child.kind === 'file') {
        if (matches(child)) {
          groups.push({
            row: { ...base, open: false, changes: 0, change: child.change },
            inner: []
          })
        }
        continue
      }
      if (filtering) {
        const inner = collect(child, level + 1)
        if (inner.length > 0) {
          groups.push({
            row: { ...base, open: true, changes: child.changes, change: undefined },
            inner
          })
        }
      } else {
        const open = expanded.has(child.path)
        groups.push({
          row: { ...base, open, changes: child.changes, change: undefined },
          inner: open ? collect(child, level + 1) : []
        })
      }
    }
    const rows: TreeRow[] = []
    groups.forEach(({ row, inner }, index) => {
      row.position = index + 1
      row.siblings = groups.length
      rows.push(row, ...inner)
    })
    return rows
  }
  return collect(root, 1)
}

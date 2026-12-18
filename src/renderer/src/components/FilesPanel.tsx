import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type UIEvent
} from 'react'
import { useStore } from 'zustand'
import { CHANGE_LETTER, type FilesSnapshot } from '@shared/files'
import { FILES_WIDTH } from '@shared/settings'
import { buildTree, visibleRows, type TreeRow } from '@renderer/files/tree'
import { useMessages } from '@renderer/i18n/use-messages'
import { viewOfFiles, type FilesStoreHook } from '@renderer/state/files'
import { Chevron, FileBadge, FolderIcon } from './FileIcon'
import { FILES_PANEL_ID } from './files-panel-id'
import { SideResizeHandle } from './SideResizeHandle'
import styles from './FilesPanel.module.css'

/** Rows drawn above and below the visible part, so scrolling stays smooth. */
const OVERSCAN = 12
/** Before the tree knows its height (and in tests), draw this many rows. */
const FIRST_DRAW = 200

interface FilesPanelProps {
  /** Whose files to show; null in the home folder while its terminal is in no folder. */
  projectId: string | null
  /** In the home folder, the folder the terminal is in, shown above the search. */
  folderName?: string | undefined
  store: FilesStoreHook
  fontSize: number
  /** Called when a file is chosen (click, Enter). */
  onOpenFile?: (path: string) => void
  /** Files an agent changed, by path, with the agent's name. */
  changedBy?: ReadonlyMap<string, string> | undefined
  /** The panel's width in px, and where a new one goes once dragged. */
  width?: number
  onWidthChange?: (width: number) => void
}

/**
 * The project's files on the right: a search, the tree, and git's
 * letters and line counts.
 * Big repositories stay fast because only the rows on screen are drawn.
 */
export function FilesPanel({
  projectId: shownId,
  folderName,
  store,
  fontSize,
  onOpenFile,
  changedBy,
  width = FILES_WIDTH.default,
  onWidthChange
}: FilesPanelProps) {
  const t = useMessages()
  // Follows the pointer while dragging, and holds the new width until the
  // saved one comes back, so the panel doesn't jump back in between.
  // It counts only while the saved width is still the one it started from.
  const [drag, setDrag] = useState<{ width: number; from: number } | null>(null)
  const shownWidth = drag?.from === width ? drag.width : width
  const setDragWidth = (next: number): void => {
    setDrag({ width: next, from: width })
  }
  // With nothing to show, the panel keeps its place and says how to fill it.
  const projectId = shownId ?? ''
  const snapshot = useStore(store, (state) => state.snapshots[projectId])
  const failed = useStore(store, (state) => state.failed[projectId] === true)
  const view = useStore(store, (state) => viewOfFiles(state, projectId))
  const actions = store.getState()

  const tree = useMemo(
    () => (snapshot ? buildTree(snapshot.files, snapshot.changes) : null),
    [snapshot]
  )
  const expanded = useMemo(() => new Set(view.expanded), [view.expanded])
  const rows = useMemo(
    () => (tree ? visibleRows(tree, { expanded, query: view.query }) : []),
    [tree, expanded, view.query]
  )

  const treeFont = Math.max(13, fontSize - 2)
  const rowHeight = Math.max(30, Math.round(treeFont * 1.6) + 8)

  return (
    <aside
      id={FILES_PANEL_ID}
      className={styles.panel}
      aria-label={t.filesLabel}
      style={{ fontSize: treeFont, width: shownWidth }}
    >
      {onWidthChange && (
        <SideResizeHandle
          label={t.filesResize}
          width={shownWidth}
          min={FILES_WIDTH.min}
          // Leave the code at least 360px beside the panel.
          max={() => Math.max(FILES_WIDTH.min, Math.min(FILES_WIDTH.max, window.innerWidth - 360))}
          onResize={setDragWidth}
          onCommit={(next) => {
            setDragWidth(next)
            onWidthChange(next)
          }}
          onReset={() => {
            setDragWidth(FILES_WIDTH.default)
            onWidthChange(FILES_WIDTH.default)
          }}
        />
      )}
      {shownId === null ? (
        <p className={styles.note}>{t.filesHomeHint}</p>
      ) : (
        <>
          <div className={styles.header}>
            {folderName && <p className={styles.folder}>{folderName}</p>}
            <label className={styles.search}>
              <span className="visually-hidden">{t.filesSearch}</span>
              <input
                type="search"
                value={view.query}
                placeholder={t.filesSearchPlaceholder}
                spellCheck={false}
                onChange={(event) => {
                  actions.setQuery(projectId, event.target.value)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && view.query !== '') {
                    event.stopPropagation()
                    actions.setQuery(projectId, '')
                  }
                }}
              />
            </label>
          </div>

          <PanelNote snapshot={snapshot} failed={failed} rows={rows} view={view} />

          {rows.length > 0 && (
            <TreeList
              key={projectId}
              rows={rows}
              rowHeight={rowHeight}
              selected={view.selected}
              changedBy={changedBy}
              onToggle={(path) => {
                actions.toggleFolder(projectId, path)
              }}
              onSetOpen={(path, open) => {
                actions.setFolderOpen(projectId, path, open)
              }}
              onSelect={(path, open) => {
                actions.select(projectId, path)
                if (open) onOpenFile?.(path)
              }}
            />
          )}
        </>
      )}
    </aside>
  )
}

function PanelNote({
  snapshot,
  failed,
  rows,
  view
}: {
  snapshot: FilesSnapshot | undefined
  failed: boolean
  rows: readonly TreeRow[]
  view: { query: string }
}) {
  const t = useMessages()
  let note: string | null = null
  if (failed) note = t.filesFailed
  else if (!snapshot) note = t.filesLoading
  else if (rows.length === 0) {
    if (view.query.trim() !== '') note = t.filesNoMatch
    else note = t.filesEmpty
  }
  return (
    <>
      {note && (
        <p className={styles.note} role="status">
          {note}
        </p>
      )}
      {snapshot?.truncated && (
        <p className={styles.note}>{t.filesTruncated(snapshot.files.length)}</p>
      )}
    </>
  )
}

interface TreeListProps {
  rows: readonly TreeRow[]
  rowHeight: number
  selected: string | null
  changedBy?: ReadonlyMap<string, string> | undefined
  onToggle: (path: string) => void
  onSetOpen: (path: string, open: boolean) => void
  onSelect: (path: string, open: boolean) => void
}

/**
 * A WAI-ARIA tree with one tab stop: arrows move, Right/Left open and
 * close folders, Home/End jump, Enter opens.
 */
function TreeList({
  rows,
  rowHeight,
  selected,
  changedBy,
  onToggle,
  onSetOpen,
  onSelect
}: TreeListProps) {
  const t = useMessages()
  const scroller = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [height, setHeight] = useState(0)
  const [focusPath, setFocusPath] = useState<string | null>(null)
  const wantFocus = useRef(false)

  useLayoutEffect(() => {
    const element = scroller.current
    if (!element) return
    setHeight(element.clientHeight)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      setHeight(element.clientHeight)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [])

  const indexOf = (path: string | null): number =>
    path === null ? -1 : rows.findIndex((row) => row.path === path)
  const focusIndex = Math.max(0, indexOf(focusPath) === -1 ? indexOf(selected) : indexOf(focusPath))

  const first = height > 0 ? Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN) : 0
  const last =
    height > 0
      ? Math.min(rows.length, Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN)
      : Math.min(rows.length, FIRST_DRAW)
  // The row with the tab stop is always drawn, so Tab can reach the tree.
  const indexes = Array.from({ length: last - first }, (_, offset) => first + offset)
  if (focusIndex < first || focusIndex >= last) indexes.push(focusIndex)

  // After a key moves focus, bring that row on screen and focus it.
  useEffect(() => {
    if (!wantFocus.current) return
    const element = scroller.current
    if (!element) return
    const top = focusIndex * rowHeight
    if (top < element.scrollTop) element.scrollTop = top
    else if (top + rowHeight > element.scrollTop + element.clientHeight) {
      element.scrollTop = top + rowHeight - element.clientHeight
    }
    const row = element.querySelector<HTMLElement>(`[data-index="${String(focusIndex)}"]`)
    if (row) {
      row.focus({ preventScroll: true })
      wantFocus.current = false
    }
  })

  const moveTo = (index: number): void => {
    const row = rows[Math.max(0, Math.min(rows.length - 1, index))]
    if (!row) return
    wantFocus.current = true
    setFocusPath(row.path)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const row = rows[focusIndex]
    if (!row) return
    const pageRows = Math.max(1, Math.floor(height / rowHeight) - 1)
    switch (event.key) {
      case 'ArrowDown':
        moveTo(focusIndex + 1)
        break
      case 'ArrowUp':
        moveTo(focusIndex - 1)
        break
      case 'PageDown':
        moveTo(focusIndex + pageRows)
        break
      case 'PageUp':
        moveTo(focusIndex - pageRows)
        break
      case 'Home':
        moveTo(0)
        break
      case 'End':
        moveTo(rows.length - 1)
        break
      case 'ArrowRight':
        if (row.kind === 'folder' && !row.open) onSetOpen(row.path, true)
        else if (row.kind === 'folder') moveTo(focusIndex + 1)
        else return
        break
      case 'ArrowLeft':
        if (row.kind === 'folder' && row.open) onSetOpen(row.path, false)
        else if (row.parent !== '') moveTo(indexOf(row.parent))
        else return
        break
      case 'Enter':
      case ' ':
        if (row.kind === 'folder') onToggle(row.path)
        else onSelect(row.path, true)
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <div
      ref={scroller}
      className={styles.scroller}
      role="tree"
      aria-label={t.filesTree}
      onKeyDown={onKeyDown}
      onScroll={(event: UIEvent<HTMLDivElement>) => {
        setScrollTop(event.currentTarget.scrollTop)
      }}
    >
      <div role="presentation" className={styles.sizer} style={{ height: rows.length * rowHeight }}>
        {indexes.map((index) => {
          const row = rows[index]
          if (!row) return null
          return (
            <Row
              key={row.path}
              row={row}
              index={index}
              top={index * rowHeight}
              height={rowHeight}
              focusable={index === focusIndex}
              selected={row.path === selected}
              by={row.kind === 'file' ? changedBy?.get(row.path) : undefined}
              onClick={() => {
                setFocusPath(row.path)
                if (row.kind === 'folder') onToggle(row.path)
                else onSelect(row.path, true)
              }}
            />
          )
        })}
      </div>
    </div>
  )
}

interface RowProps {
  row: TreeRow
  index: number
  top: number
  height: number
  focusable: boolean
  selected: boolean
  /** The agent that changed this file, if one did. */
  by?: string | undefined
  onClick: () => void
}

function Row({ row, index, top, height, focusable, selected, by, onClick }: RowProps) {
  const t = useMessages()
  const change = row.change
  const lines =
    change && change.added !== null && change.removed !== null
      ? { added: change.added, removed: change.removed }
      : null
  const title = change
    ? [
        row.path,
        t.filesChangeKind[change.kind],
        lines ? `+${String(lines.added)} −${String(lines.removed)}` : null,
        by ? t.agentsBy(by) : null
      ]
        .filter(Boolean)
        .join(' · ')
    : row.path
  // Words for screen readers in place of the letters and numbers, after the name
  // that's on screen.
  const details = [
    row.kind === 'folder' && row.changes > 0 ? t.filesChangedCount(row.changes) : null,
    change ? t.filesChangeKind[change.kind] : null,
    lines ? t.filesLines(lines.added, lines.removed) : null,
    by ? t.agentsBy(by) : null
  ].filter(Boolean)

  return (
    <div
      role="treeitem"
      className={styles.row}
      data-index={index}
      data-kind={row.kind}
      data-change={change?.kind}
      aria-level={row.level}
      aria-posinset={row.position}
      aria-setsize={row.siblings}
      aria-expanded={row.kind === 'folder' ? row.open : undefined}
      aria-selected={row.kind === 'file' ? selected : undefined}
      tabIndex={focusable ? 0 : -1}
      title={title}
      style={{ top, height, paddingLeft: 6 + (row.level - 1) * 16 }}
      onClick={onClick}
    >
      {Array.from({ length: row.level - 1 }, (_, depth) => (
        <span
          key={depth}
          aria-hidden="true"
          className={styles.guide}
          style={{ left: 15 + depth * 16 }}
        />
      ))}
      {row.kind === 'folder' ? (
        <>
          <Chevron open={row.open} />
          <FolderIcon open={row.open} />
        </>
      ) : (
        <>
          <span aria-hidden="true" className={styles.chevronSpace} />
          <FileBadge path={row.path} />
        </>
      )}
      <span className={styles.name}>{row.name}</span>
      {details.length > 0 && <span className="visually-hidden">, {details.join(', ')}</span>}
      {row.kind === 'folder' && row.changes > 0 && (
        <span className={styles.folderCount} aria-hidden="true">
          <span aria-hidden="true" className={styles.countDot} />
          {row.changes}
        </span>
      )}
      {change && (
        <span className={styles.meta} aria-hidden="true">
          {by && <span className={styles.by}>{t.agentsBy(by)}</span>}
          {lines && (
            <span className={styles.lines}>
              <span className={styles.added}>+{lines.added}</span>{' '}
              <span className={styles.removed}>−{lines.removed}</span>
            </span>
          )}
          <span className={styles.letter}>{CHANGE_LETTER[change.kind]}</span>
        </span>
      )}
    </div>
  )
}

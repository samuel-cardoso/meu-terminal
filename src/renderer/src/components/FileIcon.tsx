import { extensionOf } from '@shared/files'
import styles from './FilesPanel.module.css'

/** Short label and color per file type, as in the prototype. */
const BADGES: Record<string, { label: string; color: string }> = {
  ts: { label: 'TS', color: '#4F8CFF' },
  mts: { label: 'TS', color: '#4F8CFF' },
  cts: { label: 'TS', color: '#4F8CFF' },
  tsx: { label: 'TSX', color: '#3DC1D3' },
  jsx: { label: 'JSX', color: '#3DC1D3' },
  js: { label: 'JS', color: '#E8C547' },
  mjs: { label: 'JS', color: '#E8C547' },
  cjs: { label: 'JS', color: '#E8C547' },
  json: { label: '{}', color: '#E8A23A' },
  css: { label: '#', color: '#D46FE0' },
  scss: { label: '#', color: '#D46FE0' },
  html: { label: '<>', color: '#E86A3A' },
  md: { label: 'MD', color: '#8A93A6' },
  mdx: { label: 'MD', color: '#8A93A6' },
  svg: { label: 'SVG', color: '#B69CFF' },
  env: { label: 'ENV', color: '#5FBF77' },
  yml: { label: 'YML', color: '#E86A3A' },
  yaml: { label: 'YML', color: '#E86A3A' },
  sh: { label: '$', color: '#5FBF77' },
  py: { label: 'PY', color: '#4F8CFF' },
  go: { label: 'GO', color: '#3DC1D3' },
  rs: { label: 'RS', color: '#E8A23A' }
}

const FALLBACK = { label: '·', color: '#8A93A6' }

export function FileBadge({ path }: { path: string }) {
  const badge = BADGES[extensionOf(path)] ?? FALLBACK
  return (
    <span
      aria-hidden="true"
      className={styles.badge}
      style={{ background: badge.color }}
      data-wide={badge.label.length > 2 || undefined}
    >
      {badge.label}
    </span>
  )
}

export function FolderIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={styles.folderIcon}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      {open ? (
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H7l-4 9V7Z M3 19l4-9h15l-4 9H3Z" />
      ) : (
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
      )}
    </svg>
  )
}

export function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={styles.chevron}
      data-open={open || undefined}
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  )
}

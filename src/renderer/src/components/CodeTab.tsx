import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { useStore } from 'zustand'
import { baseName, type FileChange } from '@shared/files'
import type { MeuTerminalApi } from '@shared/ipc'
import type { DiffLayout, Theme } from '@shared/settings'
import { FileSession, track } from '@renderer/code/file-session'
import { MarkdownPreview } from '@renderer/code/MarkdownPreview'
import { useMessages } from '@renderer/i18n/use-messages'
import { viewOfCode, type CodeOrigin, type CodeStoreHook } from '@renderer/state/code'
import buttons from './IconButton.module.css'
import styles from './CodeTab.module.css'

// Monaco is big: it loads the first time a code tab opens.
const EditorPane = lazy(() => import('@renderer/code/EditorPane'))

const MARKDOWN = /\.(md|markdown|mdx)$/i

const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
)

/** Two columns: the last commit on the left, your text on the right. */
const SideBySideIcon = () => (
  <Icon>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M12 4v16M6.5 9h3M14.5 9h3M14.5 13h3M6.5 13h2" />
  </Icon>
)

/** An open eye: the formatted preview. */
const PreviewIcon = () => (
  <Icon>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
)

export type CodeFilesApi = Pick<
  MeuTerminalApi['files'],
  'read' | 'write' | 'original' | 'onTouched'
>

export interface CodeTabProps {
  tabKey: string
  projectId: string
  path: string
  active: boolean
  theme: Theme
  fontSize: number
  /** The project's color, for the cursor. */
  cursorColor: string
  /** How the file differs from the last commit, if it does. */
  change: FileChange | undefined
  layout: DiffLayout
  onLayoutChange: (layout: DiffLayout) => void
  code: CodeStoreHook
  /** Goes back to the Agents view the file was opened from. */
  onBackToAgents?: (origin: CodeOrigin) => void
  api?: CodeFilesApi
}

/**
 * One file in a tab: a header with where it lives and how it changed, and
 * the editor below, which shows every change in green or red as you type.
 * Markdown files open as a formatted preview. Edits save on their own.
 */
export function CodeTab({
  tabKey,
  projectId,
  path,
  active,
  theme,
  fontSize,
  cursorColor,
  change,
  layout,
  onLayoutChange,
  code,
  onBackToAgents,
  api = window.meuTerminal.files
}: CodeTabProps) {
  const t = useMessages()
  const name = baseName(path)
  const [session] = useState(() => new FileSession({ api, projectId, path }))
  const state = useSyncExternalStore(
    (listener) => session.subscribe(listener),
    () => session.state
  )
  const view = useStore(code, (store) => viewOfCode(store, tabKey))
  const [original, setOriginal] = useState<string | null>(null)
  const [originalVersion, setOriginalVersion] = useState(0)

  const deleted = change?.kind === 'deleted' && state.status === 'missing'
  const editable = state.status === 'ready'
  const markdown = MARKDOWN.test(path)
  const previewing = markdown && editable && (view.preview ?? true)
  // A file git has never seen is new in full; one it ignores is compared
  // with the text it had when the tab opened.
  const base = original ?? (change && change.kind !== 'deleted' ? '' : null)

  useEffect(() => {
    const stop = track(session)
    void session.load()
    return () => {
      stop()
      void session.dispose()
      code.getState().forget(tabKey)
    }
  }, [session, code, tabKey])

  useEffect(() => {
    if (state.status === 'ready' || state.status === 'missing') {
      code.getState().setSave(tabKey, state.save)
    }
  }, [code, tabKey, state.status, state.save])

  // Other programs (git, an agent, another editor) change files too.
  useEffect(
    () =>
      api.onTouched((event) => {
        if (event.projectId !== projectId) return
        const paths = event.paths
        if (paths === null || paths.includes(path)) void session.diskChanged()
        // A commit or a checkout moves what "the last commit" means.
        if (paths === null || paths.some((touched) => touched.startsWith('.git/'))) {
          setOriginalVersion((version) => version + 1)
        }
      }),
    [api, projectId, path, session]
  )

  // Coming back to a tab, catch up with what happened while it was hidden.
  useEffect(() => {
    if (active && state.status !== 'loading') void session.diskChanged()
    // Only when the tab comes back, not on every status change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, session])

  useEffect(() => {
    let current = true
    api.original(projectId, path).then(
      (text) => {
        if (current) setOriginal(text)
      },
      () => {
        if (current) setOriginal(null)
      }
    )
    return () => {
      current = false
    }
  }, [api, projectId, path, originalVersion, active, change?.added, change?.removed])

  const parts = path.split('/')
  const megabytes = state.size === null ? '' : (state.size / 1024 / 1024).toFixed(1)

  let body: React.ReactNode
  if (state.status === 'loading') {
    body = <p className={styles.note}>{t.codeOpening}</p>
  } else if (state.status === 'binary') {
    body = <p className={styles.note}>{t.codeBinary}</p>
  } else if (state.status === 'tooLarge') {
    body = <p className={styles.note}>{t.codeTooLarge(megabytes)}</p>
  } else if (state.status === 'missing' && !deleted) {
    body = <p className={styles.note}>{t.codeMissing}</p>
  } else if (previewing) {
    body = <MarkdownPreview text={session.text} fontSize={fontSize} label={t.codePreviewOf(name)} />
  } else {
    body = (
      <Suspense fallback={<p className={styles.note}>{t.codeOpening}</p>}>
        <EditorPane
          session={session}
          revision={state.revision}
          modelKey={tabKey}
          path={path}
          layout={layout}
          original={base}
          readOnly={!editable}
          active={active}
          theme={theme}
          cursorColor={cursorColor}
          fontSize={fontSize}
          label={t.codeEditorLabel(name)}
          diffLabel={t.codeDiffLabel(name)}
          onCursor={(line, column) => {
            code.getState().setCursor(tabKey, line, column)
          }}
        />
      </Suspense>
    )
  }

  return (
    <section
      className={styles.tab}
      hidden={!active}
      role="tabpanel"
      id={`panel-${tabKey}`}
      aria-labelledby={`tab-${tabKey}`}
    >
      <header className={styles.header}>
        {view.origin && onBackToAgents && (
          <button
            type="button"
            className={styles.back}
            title={t.agentsBackLabel}
            aria-label={t.agentsBackLabel}
            onClick={() => {
              if (view.origin) onBackToAgents(view.origin)
            }}
          >
            {t.agentsBack}
          </button>
        )}
        <nav aria-label={t.codePathLabel} className={styles.crumbs}>
          {parts.map((part, index) => (
            <span key={`${String(index)}-${part}`} className={styles.crumb}>
              {index > 0 && (
                <span aria-hidden="true" className={styles.separator}>
                  ›
                </span>
              )}
              <span
                className={index === parts.length - 1 ? styles.fileName : undefined}
                aria-current={index === parts.length - 1 ? 'page' : undefined}
              >
                {part}
              </span>
            </span>
          ))}
        </nav>
        {change && (
          <span className={styles.change}>
            <span className="visually-hidden">{t.codeChangeKind[change.kind]}</span>
            {change.added !== null && change.removed !== null && (
              <>
                <span className={styles.added} aria-hidden="true">
                  +{change.added}
                </span>
                <span className={styles.removed} aria-hidden="true">
                  −{change.removed}
                </span>
                <span className="visually-hidden">
                  {t.filesLines(change.added, change.removed)}
                </span>
              </>
            )}
          </span>
        )}
        {view.origin && <span className={styles.by}>{t.agentsBy(view.origin.agent)}</span>}
        <span className={styles.spacer} />
        <div className={styles.tools}>
          {markdown && editable && (
            <button
              type="button"
              className={`${buttons.toggle} ${buttons.tip}`}
              aria-pressed={previewing}
              aria-label={t.codePreview}
              data-tip={t.codePreview}
              data-tip-side="end"
              onClick={() => {
                code.getState().setPreview(tabKey, !previewing)
              }}
            >
              <PreviewIcon />
            </button>
          )}
          {change && !previewing && (
            <button
              type="button"
              className={`${buttons.toggle} ${buttons.tip}`}
              aria-pressed={layout === 'split'}
              aria-label={t.codeLayoutSplit}
              data-tip={`${t.codeLayoutSplit} (⌘⇧D)`}
              data-tip-side="end"
              onClick={() => {
                onLayoutChange(layout === 'split' ? 'unified' : 'split')
              }}
            >
              <SideBySideIcon />
            </button>
          )}
        </div>
      </header>
      {state.conflict && (
        <div className={styles.banner} role="alert">
          <span>{t.codeConflict(name)}</span>
          <span className={styles.spacer} />
          <button
            type="button"
            className={styles.bannerButton}
            onClick={() => {
              session.useDisk()
            }}
          >
            {t.codeUseDisk}
          </button>
          <button
            type="button"
            className={styles.bannerButton}
            onClick={() => {
              void session.keepMine()
            }}
          >
            {t.codeKeepMine}
          </button>
        </div>
      )}
      {state.save === 'gone' && (
        <div className={styles.banner} role="alert">
          {t.codeGone(name)}
        </div>
      )}
      {deleted && <p className={styles.deletedNote}>{t.codeDeleted}</p>}
      <div className={styles.body}>{body}</div>
    </section>
  )
}

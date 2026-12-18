import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { useStore } from 'zustand'
import { baseName, type FileChange } from '@shared/files'
import type { MeuTerminalApi } from '@shared/ipc'
import type { DiffLayout, Theme } from '@shared/settings'
import { FileSession, track } from '@renderer/code/file-session'
import { useMessages } from '@renderer/i18n/use-messages'
import {
  viewOfCode,
  type CodeMode,
  type CodeOrigin,
  type CodeStoreHook
} from '@renderer/state/code'
import styles from './CodeTab.module.css'

// Monaco is big: it loads the first time a code tab opens.
const EditorPane = lazy(() => import('@renderer/code/EditorPane'))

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

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className={styles.segmented}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={styles.segment}
          aria-pressed={option.value === value}
          onClick={() => {
            onChange(option.value)
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/**
 * One file in a tab: a header with where it lives and how it changed, and
 * the editor (or the changes view) below. Edits save on their own.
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
  // Only a changed file has changes to show.
  const mode: CodeMode = deleted ? 'changes' : change ? view.mode : 'code'
  const editable = state.status === 'ready'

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
    if (mode !== 'changes') return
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
  }, [api, projectId, path, mode, originalVersion, active, change?.added, change?.removed])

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
  } else {
    body = (
      <Suspense fallback={<p className={styles.note}>{t.codeOpening}</p>}>
        <EditorPane
          session={session}
          revision={state.revision}
          modelKey={tabKey}
          path={path}
          mode={mode}
          layout={layout}
          original={original}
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
          <span className={styles.change} data-kind={change.kind}>
            <span className={styles.badge}>{t.codeChangeKind[change.kind]}</span>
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
        {change && !deleted && (
          <Segmented
            label={t.codeModeLabel}
            value={mode}
            options={[
              { value: 'code', label: t.codeModeCode },
              { value: 'changes', label: t.codeModeChanges }
            ]}
            onChange={(next) => {
              code.getState().setMode(tabKey, next)
            }}
          />
        )}
        {mode === 'changes' && (
          <Segmented
            label={t.codeLayoutLabel}
            value={layout}
            options={[
              { value: 'unified', label: t.codeLayoutUnified },
              { value: 'split', label: t.codeLayoutSplit }
            ]}
            onChange={onLayoutChange}
          />
        )}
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

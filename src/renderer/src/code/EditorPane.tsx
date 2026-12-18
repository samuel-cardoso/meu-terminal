import { useEffect, useLayoutEffect, useRef } from 'react'
import type { DiffLayout, Theme } from '@shared/settings'
import { typography } from '@shared/theme/tokens'
import { type TextLook, useTextLook } from '@renderer/state/text-look'
import { editorTheme, editorThemeName } from './editor-theme'
import type { FileSession } from './file-session'
import { monaco } from './monaco'
import styles from './EditorPane.module.css'

type Editor = ReturnType<ReturnType<typeof monaco.editor.createDiffEditor>['getModifiedEditor']>
type DiffEditor = ReturnType<typeof monaco.editor.createDiffEditor>
type Model = ReturnType<typeof monaco.editor.createModel>

export interface EditorPaneProps {
  session: FileSession
  /** Goes up when the text came from disk and should replace the editor's. */
  revision: number
  /** Unique per tab, so two projects can open files with the same path. */
  modelKey: string
  path: string
  layout: DiffLayout
  /**
   * What the file is compared with: the last commit, or "" for a new file.
   * Null means the text as it was when the tab opened, so edits to files
   * git doesn't track still show where they are.
   */
  original: string | null
  readOnly: boolean
  active: boolean
  theme: Theme
  cursorColor: string
  fontSize: number
  label: string
  diffLabel: string
  onCursor: (line: number, column: number) => void
}

/** Takes the widget down without touching the models it showed. */
function disposeWidget(current: { editor: Editor; diff: DiffEditor; cursor: { dispose(): void } }) {
  current.cursor.dispose()
  current.diff.setModel(null)
  current.diff.dispose()
}

const definedThemes = new Set<string>()
let fontsMeasured = false

/** Registers (once) and shows the theme with this cursor color. */
function useTheme(theme: Theme, cursor: string, active: boolean): void {
  useEffect(() => {
    if (!active) return
    const name = editorThemeName(theme, cursor)
    if (!definedThemes.has(name)) {
      monaco.editor.defineTheme(name, editorTheme(theme, cursor))
      definedThemes.add(name)
    }
    // One theme for every editor: fine, only one project is on screen.
    monaco.editor.setTheme(name)
  }, [theme, cursor, active])
}

const MONACO_CURSOR = { bar: 'line', block: 'block', underline: 'underline' } as const

const editorOptions = (fontSize: number, look: TextLook) => ({
  fontFamily: look.fontFamily,
  fontWeight: String(typography.fontWeight.regular),
  fontSize,
  lineHeight: Math.round(fontSize * look.lineHeight),
  cursorStyle: MONACO_CURSOR[look.cursorStyle],
  cursorBlinking: look.cursorBlink ? ('blink' as const) : ('solid' as const),
  letterSpacing: Math.round(fontSize * typography.terminalLetterSpacingEm * 10) / 10,
  fontLigatures: false
})

/**
 * The Monaco editor for one code tab. It is always a diff editor: with no
 * changes it reads as plain code, and as soon as a line changes it shows
 * in green or red right where it is, in one column or side by side.
 */
export default function EditorPane(props: EditorPaneProps) {
  const { session, revision, modelKey, path, layout, original, readOnly, active } = props
  const { theme, cursorColor, fontSize, label, diffLabel, onCursor } = props
  const host = useRef<HTMLDivElement>(null)
  const model = useRef<Model | null>(null)
  const originalModel = useRef<Model | null>(null)
  const widget = useRef<Parameters<typeof disposeWidget>[0] | null>(null)
  const applying = useRef(false)
  const look = useTextLook()
  const latest = useRef({ onCursor, fontSize, look, label, diffLabel, readOnly, layout })
  useLayoutEffect(() => {
    latest.current = { onCursor, fontSize, look, label, diffLabel, readOnly, layout }
  })

  useTheme(theme, cursorColor, active)

  // The text lives in one model for the tab's whole life.
  useEffect(() => {
    const uri = monaco.Uri.from({ scheme: 'file', path: `/${modelKey}/${path}` })
    const text = monaco.editor.createModel(session.text, undefined, uri)
    const old = monaco.editor.createModel(
      original ?? session.text,
      text.getLanguageId(),
      monaco.Uri.from({ scheme: 'meu-original', path: `/${modelKey}/${path}` })
    )
    model.current = text
    originalModel.current = old
    const listener = text.onDidChangeContent(() => {
      if (!applying.current) session.edit(text.getValue())
    })
    if (!fontsMeasured) {
      fontsMeasured = true
      void document.fonts.ready.then(() => {
        monaco.editor.remeasureFonts()
      })
    }
    return () => {
      listener.dispose()
      if (widget.current) disposeWidget(widget.current)
      widget.current = null
      text.dispose()
      old.dispose()
      model.current = null
      originalModel.current = null
    }
    // The model is made once; later text arrives through `revision`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, modelKey, path])

  // Text from disk replaces the editor's, as one undoable edit.
  useEffect(() => {
    const text = model.current
    if (!text || text.getValue() === session.text) return
    applying.current = true
    try {
      text.pushEditOperations(
        [],
        [{ range: text.getFullModelRange(), text: session.text }],
        () => null
      )
    } finally {
      applying.current = false
    }
  }, [session, revision])

  useEffect(() => {
    const old = originalModel.current
    if (old && original !== null && old.getValue() !== original) old.setValue(original)
  }, [original])

  // The one widget, for the tab's whole life.
  useEffect(() => {
    const container = host.current
    const text = model.current
    const old = originalModel.current
    if (!container || !text || !old) return
    const {
      fontSize: size,
      look: start,
      label: name,
      diffLabel: diffName,
      readOnly: locked
    } = latest.current
    const shared = {
      ...editorOptions(size, start),
      automaticLayout: true,
      readOnly: locked,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      smoothScrolling: false,
      cursorSmoothCaretAnimation: 'off' as const,
      cursorWidth: 2,
      renderLineHighlight: 'line' as const,
      padding: { top: 8, bottom: 8 },
      fixedOverflowWidgets: true,
      quickSuggestions: false,
      wordBasedSuggestions: 'off' as const,
      stickyScroll: { enabled: false },
      bracketPairColorization: { enabled: false },
      renderWhitespace: 'selection' as const,
      // Long lines wrap at the edge of the pane, as in IDEs, keeping their indent.
      wordWrap: 'on' as const,
      wrappingIndent: 'same' as const,
      accessibilitySupport: 'auto' as const
    }
    const diff = monaco.editor.createDiffEditor(container, {
      ...shared,
      ariaLabel: name,
      originalAriaLabel: diffName,
      modifiedAriaLabel: name,
      renderSideBySide: latest.current.layout === 'split',
      // Side by side when asked, unless the tab is really too narrow for two columns.
      renderSideBySideInlineBreakpoint: 560,
      useInlineViewWhenSpaceIsLimited: true,
      originalEditable: false,
      renderOverviewRuler: false,
      // The whole file stays on screen: this is where you edit it.
      hideUnchangedRegions: { enabled: false },
      ignoreTrimWhitespace: false
    })
    diff.setModel({ original: old, modified: text })
    const editor = diff.getModifiedEditor()
    // ⌘S saves at once, for the habit; autosave would anyway.
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      void session.flush()
    })
    const cursor = editor.onDidChangeCursorPosition(({ position }) => {
      latest.current.onCursor(position.lineNumber, position.column)
    })
    const position = editor.getPosition()
    if (position) latest.current.onCursor(position.lineNumber, position.column)
    const current = { editor, diff, cursor }
    widget.current = current
    return () => {
      // The models outlive the widget (unless they went first, on close).
      if (widget.current === current) {
        disposeWidget(current)
        widget.current = null
      }
    }
  }, [session, modelKey, path])

  useEffect(() => {
    widget.current?.diff.updateOptions(editorOptions(fontSize, look))
  }, [fontSize, look])

  // A font picked in Settings may load after the editor measured it.
  useEffect(() => {
    void document.fonts
      .load(`${String(typography.fontWeight.regular)} 16px ${look.fontFamily}`)
      .then(() => {
        monaco.editor.remeasureFonts()
      })
      .catch(() => undefined)
  }, [look.fontFamily])

  useEffect(() => {
    const diff = widget.current?.diff
    if (!diff) return
    diff.updateOptions({ renderSideBySide: layout === 'split' })
    // Inline, Monaco turns wrapping off for the hidden old side and doesn't
    // turn it back on, so the old text would run off the edge side by side.
    if (layout === 'split') diff.getOriginalEditor().updateOptions({ wordWrapOverride2: 'inherit' })
  }, [layout])

  useEffect(() => {
    widget.current?.diff.updateOptions({ readOnly })
  }, [readOnly])

  // Opening or showing a code tab puts the keyboard in it.
  useEffect(() => {
    if (active) widget.current?.editor.focus()
  }, [active])

  return <div ref={host} className={styles.host} />
}

import type { editor } from 'monaco-editor/editor/editor.api'
import type { Theme } from '@shared/settings'
import { mixHex } from '@shared/theme/contrast'
import { colors, syntaxColors } from '@shared/theme/tokens'

/** Tints for changed lines and words, painted opaque over the editor background. */
export const DIFF_TINT = { line: 0.1, word: 0.18 } as const

/** Backgrounds for added and removed lines in a theme. */
export function diffBackgrounds(theme: Theme) {
  const palette = colors[theme]
  return {
    addedLine: mixHex(palette.success, palette.window, DIFF_TINT.line),
    removedLine: mixHex(palette.danger, palette.window, DIFF_TINT.line),
    addedWord: mixHex(palette.success, palette.window, DIFF_TINT.word),
    removedWord: mixHex(palette.danger, palette.window, DIFF_TINT.word)
  }
}

/** The name a theme and cursor color get registered under. */
export function editorThemeName(theme: Theme, cursor: string): string {
  return `meu-${theme}-${cursor.replace('#', '').toLowerCase()}`
}

const strip = (hex: string): string => hex.replace('#', '')

/**
 * The editor's colors, from the same tokens as the rest of the window. The
 * cursor wears the project's color, as in the terminal.
 */
export function editorTheme(theme: Theme, cursor: string): editor.IStandaloneThemeData {
  const palette = colors[theme]
  const syntax = syntaxColors[theme]
  const diff = diffBackgrounds(theme)
  return {
    base: theme === 'dark' ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      { token: '', foreground: strip(syntax.text) },
      { token: 'comment', foreground: strip(syntax.comment), fontStyle: 'italic' },
      { token: 'keyword', foreground: strip(syntax.keyword) },
      { token: 'string', foreground: strip(syntax.string) },
      { token: 'string.escape', foreground: strip(syntax.number) },
      { token: 'regexp', foreground: strip(syntax.string) },
      { token: 'number', foreground: strip(syntax.number) },
      { token: 'type', foreground: strip(syntax.type) },
      { token: 'type.identifier', foreground: strip(syntax.type) },
      { token: 'identifier', foreground: strip(syntax.text) },
      { token: 'delimiter', foreground: strip(syntax.punctuation) },
      { token: 'operator', foreground: strip(syntax.punctuation) },
      { token: 'tag', foreground: strip(syntax.tag) },
      { token: 'metatag', foreground: strip(syntax.tag) },
      { token: 'attribute.name', foreground: strip(syntax.function) },
      { token: 'attribute.value', foreground: strip(syntax.string) },
      { token: 'key', foreground: strip(syntax.function) },
      { token: 'string.key.json', foreground: strip(syntax.function) },
      { token: 'string.value.json', foreground: strip(syntax.string) },
      { token: 'variable', foreground: strip(syntax.text) },
      { token: 'predefined', foreground: strip(syntax.function) },
      { token: 'annotation', foreground: strip(syntax.type) }
    ],
    colors: {
      'editor.background': palette.window,
      'editor.foreground': syntax.text,
      'editorCursor.foreground': cursor,
      'editorCursor.background': palette.window,
      'editorLineNumber.foreground': palette.textMuted,
      'editorLineNumber.activeForeground': palette.text,
      'editor.lineHighlightBackground': palette.surface,
      'editor.lineHighlightBorder': palette.surface,
      'editor.selectionBackground': mixHex(palette.accent, palette.window, 0.32),
      'editor.inactiveSelectionBackground': mixHex(palette.accent, palette.window, 0.18),
      'editor.selectionHighlightBackground': mixHex(palette.accent, palette.window, 0.16),
      'editor.wordHighlightBackground': mixHex(palette.accent, palette.window, 0.14),
      'editor.findMatchBackground': mixHex(palette.warning, palette.window, 0.4),
      'editor.findMatchHighlightBackground': mixHex(palette.warning, palette.window, 0.2),
      'editorIndentGuide.background1': palette.divider,
      'editorIndentGuide.activeBackground1': palette.controlBorder,
      'editorWhitespace.foreground': palette.controlBorder,
      'editorBracketMatch.background': palette.selected,
      'editorBracketMatch.border': palette.controlBorder,
      'editorGutter.background': palette.window,
      'editorWidget.background': palette.surface,
      'editorWidget.foreground': palette.text,
      'editorWidget.border': palette.controlBorder,
      'input.background': palette.control,
      'input.foreground': palette.text,
      'input.border': palette.controlBorder,
      'inputOption.activeBorder': palette.accent,
      focusBorder: palette.focusRing,
      'scrollbar.shadow': palette.window,
      'scrollbarSlider.background': palette.controlBorder,
      'scrollbarSlider.hoverBackground': palette.textMuted,
      'scrollbarSlider.activeBackground': palette.textMuted,
      'diffEditor.insertedLineBackground': diff.addedLine,
      'diffEditor.removedLineBackground': diff.removedLine,
      'diffEditor.insertedTextBackground': diff.addedWord,
      'diffEditor.removedTextBackground': diff.removedWord,
      'diffEditorGutter.insertedLineBackground': diff.addedLine,
      'diffEditorGutter.removedLineBackground': diff.removedLine,
      'diffEditor.diagonalFill': palette.divider,
      'diffEditor.unchangedRegionBackground': palette.sidebar,
      'diffEditor.unchangedRegionForeground': palette.textSecondary,
      'diffEditor.unchangedCodeBackground': palette.window,
      'diffEditor.move.border': palette.controlBorder
    }
  }
}

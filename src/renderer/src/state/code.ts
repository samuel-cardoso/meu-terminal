import { create } from 'zustand'
import type { SaveState } from '@renderer/code/file-session'

/** Where a file was opened from, when an agent changed it. */
export interface CodeOrigin {
  /** The agent's name, as in "by Claude Code". */
  agent: string
  /** The group whose team was on screen, or null for one project's agents. */
  team: string | null
}

export interface CodeTabView {
  /** Cursor position, from 1, for the status bar. */
  line: number
  column: number
  /** Null until the file has loaded. */
  save: SaveState | null
  /** Set when the file was opened from the Agents view. */
  origin: CodeOrigin | null
  /** Markdown files: the formatted preview (true) or the text (false); null until chosen. */
  preview: boolean | null
}

export const DEFAULT_CODE_VIEW: Readonly<CodeTabView> = Object.freeze({
  line: 1,
  column: 1,
  save: null,
  origin: null,
  preview: null
})

export interface CodeState {
  /** By tab key. */
  views: Record<string, CodeTabView>
  setCursor: (key: string, line: number, column: number) => void
  setSave: (key: string, save: SaveState) => void
  setOrigin: (key: string, origin: CodeOrigin | null) => void
  setPreview: (key: string, preview: boolean) => void
  /** Drops what was kept about a closed tab. */
  forget: (key: string) => void
}

export const viewOfCode = (state: Pick<CodeState, 'views'>, key: string | null): CodeTabView =>
  (key === null ? undefined : state.views[key]) ?? DEFAULT_CODE_VIEW

export const createCodeStore = () =>
  create<CodeState>()((set, get) => {
    const patch = (key: string, change: Partial<CodeTabView>): void => {
      set(({ views }) => ({ views: { ...views, [key]: { ...viewOfCode(get(), key), ...change } } }))
    }
    return {
      views: {},
      setCursor(key, line, column) {
        const view = viewOfCode(get(), key)
        if (view.line !== line || view.column !== column) patch(key, { line, column })
      },
      setSave(key, save) {
        if (viewOfCode(get(), key).save !== save) patch(key, { save })
      },
      setOrigin(key, origin) {
        patch(key, { origin })
      },
      setPreview(key, preview) {
        patch(key, { preview })
      },
      forget(key) {
        set(({ views }) => ({
          views: Object.fromEntries(
            Object.entries(views).filter(([candidate]) => candidate !== key)
          )
        }))
      }
    }
  })

export type CodeStoreHook = ReturnType<typeof createCodeStore>

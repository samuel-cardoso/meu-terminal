import { create } from 'zustand'
import type { SaveState } from '@renderer/code/file-session'

/** A code tab shows the file to edit, or how it differs from the last commit. */
export type CodeMode = 'code' | 'changes'

export interface CodeTabView {
  mode: CodeMode
  /** Cursor position, from 1, for the status bar. */
  line: number
  column: number
  /** Null until the file has loaded. */
  save: SaveState | null
}

export const DEFAULT_CODE_VIEW: Readonly<CodeTabView> = Object.freeze({
  mode: 'code',
  line: 1,
  column: 1,
  save: null
})

export interface CodeState {
  /** By tab key. */
  views: Record<string, CodeTabView>
  setMode: (key: string, mode: CodeMode) => void
  toggleMode: (key: string) => void
  setCursor: (key: string, line: number, column: number) => void
  setSave: (key: string, save: SaveState) => void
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
      setMode(key, mode) {
        patch(key, { mode })
      },
      toggleMode(key) {
        patch(key, { mode: viewOfCode(get(), key).mode === 'code' ? 'changes' : 'code' })
      },
      setCursor(key, line, column) {
        const view = viewOfCode(get(), key)
        if (view.line !== line || view.column !== column) patch(key, { line, column })
      },
      setSave(key, save) {
        if (viewOfCode(get(), key).save !== save) patch(key, { save })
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

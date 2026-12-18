import type { IBuffer, Terminal } from '@xterm/xterm'
import {
  isTypingKey,
  keysToDelete,
  keysToMove,
  macEditingKeys,
  type CellPosition,
  type KeyModes,
  type LineCells
} from './line-editing'

export interface LineEditing {
  /** Sends what was typed, after any cursor move still being worked out. */
  type: (data: string) => void
  dispose: () => void
}

function cellsOf(buffer: IBuffer): LineCells {
  return {
    row: (y) => {
      const line = buffer.getLine(y)
      if (!line) return undefined
      return {
        isWrapped: line.isWrapped,
        length: line.length,
        width: (x) => line.getCell(x)?.getWidth() ?? 1,
        chars: (x) => line.getCell(x)?.getChars() ?? ''
      }
    }
  }
}

/**
 * A line editor (zsh, bash, Claude Code's prompt) is waiting for typing: the
 * normal screen, no program reading the mouse, and bracketed paste on, which
 * line editors turn on while they read a line and full-screen programs don't
 * need. Anything else gets the clicks and keys untouched.
 */
function lineEditorReady(term: Terminal): boolean {
  return (
    term.buffer.active.type === 'normal' &&
    term.modes.mouseTrackingMode === 'none' &&
    term.modes.bracketedPasteMode
  )
}

function cursorOf(buffer: IBuffer): CellPosition {
  return { x: buffer.cursorX, y: buffer.baseY + buffer.cursorY }
}

function modesOf(term: Terminal): KeyModes {
  return { applicationCursorKeys: term.modes.applicationCursorKeysMode }
}

/**
 * Lets the command line be edited like a text box: a click moves the cursor
 * there, Backspace or typing replaces text selected with the mouse, and on a
 * Mac ⌘/⌥ with the arrows and ⌫ do what they do in other apps. Shift+Enter
 * adds a line break. Everything
 * typed goes to the program through `type`.
 */
export function attachLineEditing(
  term: Terminal,
  container: HTMLElement,
  send: (data: string) => void,
  isMac: boolean
): LineEditing {
  // Only a plain click puts the cursor somewhere: a drag selects, a double
  // click picks a word, and ⌥/⌘ clicks keep their own meaning.
  let down: { x: number; y: number } | null = null
  const onDown = (event: MouseEvent): void => {
    const plain = event.button === 0 && !event.altKey && !event.metaKey && !event.ctrlKey
    down = plain && !event.shiftKey ? { x: event.clientX, y: event.clientY } : null
  }
  // The arrows count characters on screen, so wait for the shell to finish
  // echoing what was just typed before counting.
  let lastOutput = 0
  const parsed = term.onWriteParsed(() => {
    lastOutput = performance.now()
  })
  // Typing during that wait is held back, so it lands after the cursor moves.
  let lastTyped = 0
  let waiting = false
  let held = ''
  const type = (data: string): void => {
    if (waiting) {
      held += data
      return
    }
    lastTyped = performance.now()
    send(data)
  }
  let pendingClick = 0
  const whenQuiet = (then: () => void, waited = 0): void => {
    const now = performance.now()
    const echoing = lastTyped > 0 && now - lastTyped < 300 && now - lastOutput < 60
    const unechoed = lastTyped > lastOutput && now - lastTyped < 300
    if ((echoing || unechoed) && waited < 500) {
      pendingClick = window.setTimeout(() => {
        whenQuiet(then, waited + 30)
      }, 30)
      return
    }
    then()
  }

  // A key handled here on keydown must not reach xterm again as a keypress.
  let handled = false
  const handle = (event: KeyboardEvent, keys: string): false => {
    event.preventDefault()
    handled = true
    type(keys)
    return false
  }
  term.attachCustomKeyEventHandler((event) => {
    if (event.type !== 'keydown') {
      if (!handled) return true
      if (event.type === 'keyup') handled = false
      return false
    }
    handled = false
    if (event.isComposing) return true
    if (isMac) {
      const keys = macEditingKeys(event)
      if (keys !== null) return handle(event, keys)
    }
    // Shift+Enter starts a new line instead of running the command: ESC CR is
    // what zsh and Claude Code read as "insert a line break".
    if (
      event.key === 'Enter' &&
      event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      lineEditorReady(term)
    )
      return handle(event, '\x1b\r')
    const deletes = event.key === 'Backspace' || event.key === 'Delete'
    const types = isTypingKey(event) && !event.altKey
    if (!(deletes || types) || !term.hasSelection() || !lineEditorReady(term)) return true
    const selection = term.getSelectionPosition()
    if (!selection) return true
    const buffer = term.buffer.active
    const keys = keysToDelete(cellsOf(buffer), cursorOf(buffer), selection, modesOf(term))
    if (keys === null) return true
    term.clearSelection()
    return handle(event, types ? keys + event.key : keys)
  })

  const onUp = (event: MouseEvent): void => {
    const start = down
    down = null
    if (!start || event.detail > 1) return
    if (Math.abs(event.clientX - start.x) > 3 || Math.abs(event.clientY - start.y) > 3) return
    const screen = container.querySelector('.xterm-screen')
    if (!screen) return
    const box = screen.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) return
    const column = Math.round((event.clientX - box.left) / (box.width / term.cols))
    const row = Math.floor((event.clientY - box.top) / (box.height / term.rows))
    if (row < 0 || row >= term.rows || column < 0) return
    if (waiting) return
    waiting = true
    whenQuiet(() => {
      waiting = false
      if (!term.hasSelection() && lineEditorReady(term)) {
        const buffer = term.buffer.active
        const target = { x: Math.min(column, term.cols), y: buffer.viewportY + row }
        const keys = keysToMove(cellsOf(buffer), cursorOf(buffer), target, modesOf(term))
        if (keys) send(keys)
      }
      const rest = held
      held = ''
      if (rest) type(rest)
    })
  }
  container.addEventListener('mousedown', onDown, true)
  container.addEventListener('mouseup', onUp)
  return {
    type,
    dispose: () => {
      window.clearTimeout(pendingClick)
      parsed.dispose()
      container.removeEventListener('mousedown', onDown, true)
      container.removeEventListener('mouseup', onUp)
    }
  }
}

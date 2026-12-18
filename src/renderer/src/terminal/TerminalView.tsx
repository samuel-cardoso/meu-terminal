import { useEffect, useLayoutEffect, useRef } from 'react'
import { FitAddon } from '@xterm/addon-fit'
import { Unicode11Addon } from '@xterm/addon-unicode11'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { WebglAddon } from '@xterm/addon-webgl'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import type { PtyCreated, PtySize } from '@shared/pty'
import type { CursorStyle, Theme } from '@shared/settings'
import { typography } from '@shared/theme/tokens'
import { useMessages } from '@renderer/i18n/use-messages'
import { useTextLook } from '@renderer/state/text-look'
import { watchRedrawCopies } from './redraw-copies'
import { settledResize } from './settled-resize'
import { attachImagePreview } from './attach-image-preview'
import { attachLineEditing } from './attach-line-editing'
import { letterSpacingFor, xtermTheme } from './terminal-theme'
import styles from './TerminalView.module.css'

export interface TerminalViewProps {
  tabKey: string
  active: boolean
  theme: Theme
  fontSize: number
  /** Folder the shell starts in; the home folder when left out. */
  cwd?: string | undefined
  /** The project's color for the cursor. */
  cursorColor?: string | undefined
  onTitleChange?: ((tabKey: string, title: string) => void) | undefined
  /**
   * The process ended on its own. A shell tab gets this only for a clean
   * `exit`; with `keepOnExit` the view stays, notes the code and always calls it.
   */
  onExit: (tabKey: string, exitCode: number) => void
  /** Starts the process; a shell in `cwd` when left out. */
  start?: ((size: PtySize) => Promise<PtyCreated>) | undefined
  onStarted?: ((ptyId: string) => void) | undefined
  /** Starting failed; the view shows `failMessage`. */
  onFailed?: (() => void) | undefined
  /** Everything the process prints, e.g. to find a server's address. */
  onOutput?: ((data: string) => void) | undefined
  keepOnExit?: boolean | undefined
  exitMessage?: ((code: number) => string) | undefined
  failMessage?: string | undefined
  /** Tab panels label themselves by their tab; anything else needs a label. */
  label?: string | undefined
  /** Takes the keyboard when shown. Off for a server next to a terminal. */
  autoFocus?: boolean | undefined
}

/** Waits for the font so xterm measures the real glyphs, not a fallback. */
async function fontReady(size: number, family: string): Promise<void> {
  try {
    await document.fonts.load(
      `${String(typography.fontWeight.regular)} ${String(size)}px ${family}`
    )
  } catch {
    // Measuring a fallback font is better than no terminal at all.
  }
}

/** A thin bar, two pixels wide: easy to see, never hides a letter. */
const BAR_WIDTH = 2

/**
 * Out of focus a block becomes an outline, as in other terminals; a bar or
 * an underline keeps its shape so the cursor doesn't jump between shapes.
 */
const inactiveStyleFor = (style: CursorStyle): 'outline' | 'bar' | 'underline' =>
  style === 'block' ? 'outline' : style

/**
 * Moves the keyboard to the terminal, except while someone is moving
 * through the tab list with the arrow keys.
 */
function focusUnlessInTabs(term: Terminal): void {
  if (document.activeElement?.closest('[role="tablist"]')) return
  term.focus()
}

/**
 * One terminal: an xterm.js screen tied to one shell process in the main
 * process. Every tab keeps its terminal mounted, so switching tabs never
 * loses output; hidden tabs just aren't painted.
 */
export function TerminalView({
  tabKey,
  active,
  theme,
  fontSize,
  cwd,
  cursorColor,
  onTitleChange,
  onExit,
  start,
  onStarted,
  onFailed,
  onOutput,
  keepOnExit = false,
  exitMessage,
  failMessage,
  label,
  autoFocus = true
}: TerminalViewProps) {
  const t = useMessages()
  const look = useTextLook()
  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const ptyIdRef = useRef<string | null>(null)
  // Values read inside the long-lived effect without restarting it.
  const props = {
    active,
    theme,
    fontSize,
    cwd,
    cursorColor,
    onTitleChange,
    onExit,
    start,
    onStarted,
    onFailed,
    onOutput,
    keepOnExit,
    exitMessage,
    failMessage,
    autoFocus,
    look,
    t
  }
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const api = window.meuTerminal
    const isMac = api.platform === 'darwin'
    const life = { disposed: false }
    // A function, so TypeScript doesn't assume the flag is unchanged after an await.
    const isDisposed = (): boolean => life.disposed
    const cleanups: (() => void)[] = []

    const startLook = latest.current.look
    const term = new Terminal({
      fontFamily: startLook.fontFamily,
      fontSize: latest.current.fontSize,
      fontWeight: typography.fontWeight.regular,
      fontWeightBold: typography.fontWeight.bold,
      lineHeight: startLook.lineHeight,
      letterSpacing: letterSpacingFor(latest.current.fontSize),
      cursorStyle: startLook.cursorStyle,
      cursorWidth: BAR_WIDTH,
      cursorBlink: startLook.cursorBlink,
      cursorInactiveStyle: inactiveStyleFor(startLook.cursorStyle),
      theme: xtermTheme(latest.current.theme, latest.current.cursorColor),
      minimumContrastRatio: 4.5,
      scrollback: 10_000,
      allowProposedApi: true,
      macOptionIsMeta: false,
      macOptionClickForcesSelection: true,
      rightClickSelectsWord: isMac,
      screenReaderMode: false
    })
    termRef.current = term

    const fit = new FitAddon()
    fitRef.current = fit
    term.loadAddon(fit)
    term.loadAddon(new Unicode11Addon())
    term.unicode.activeVersion = '11'
    // Links open with ⌘-click (Ctrl-click elsewhere), so a stray click is harmless.
    term.loadAddon(
      new WebLinksAddon((event, uri) => {
        if (isMac ? event.metaKey : event.ctrlKey) void api.openExternal(uri).catch(() => undefined)
      })
    )

    // Claude Code's redraw after a new size leaves a copy above it; this
    // takes the copy out once the redraw is done.
    const redraws = watchRedrawCopies(term)
    cleanups.push(redraws.dispose)
    // The program hears of a new size once the layout stops moving.
    const ptySize = settledResize(({ cols, rows }) => {
      const id = ptyIdRef.current
      if (!id) return
      redraws.resized()
      api.terminal.resize(id, cols, rows)
    })
    const resizePty = (): void => {
      ptySize.changed({ cols: term.cols, rows: term.rows })
    }

    const fitNow = (): void => {
      if (isDisposed() || container.clientWidth === 0 || container.clientHeight === 0) return
      fit.fit()
    }
    // Several size changes in one frame (a view switch) make one fit.
    let fitFrame = 0
    const fitSoon = (): void => {
      cancelAnimationFrame(fitFrame)
      fitFrame = requestAnimationFrame(fitNow)
    }

    void (async () => {
      await fontReady(latest.current.fontSize, startLook.fontFamily)
      if (isDisposed()) return
      term.open(container)
      try {
        const webgl = new WebglAddon()
        webgl.onContextLoss(() => {
          webgl.dispose()
        })
        term.loadAddon(webgl)
      } catch {
        // No WebGL (e.g. some VMs): xterm's DOM renderer still works.
      }
      fitNow()
      if (latest.current.active && latest.current.autoFocus) focusUnlessInTabs(term)

      cleanups.push(
        api.terminal.onData(({ id, data }) => {
          if (id !== ptyIdRef.current) return
          redraws.output(data)
          term.write(data)
          latest.current.onOutput?.(data)
        }),
        api.terminal.onExit(({ id, exitCode }) => {
          if (id !== ptyIdRef.current) return
          ptyIdRef.current = null
          const { keepOnExit: keep, exitMessage: message, t: words } = latest.current
          if (exitCode === 0 && !keep) {
            latest.current.onExit(tabKey, exitCode)
            return
          }
          const note = (message ?? words.processExited)(exitCode)
          term.write(`\r\n\x1b[2m${note}\x1b[0m\r\n`)
          if (keep) latest.current.onExit(tabKey, exitCode)
        })
      )

      const editing = attachLineEditing(
        term,
        container,
        (data) => {
          const id = ptyIdRef.current
          if (id) api.terminal.write(id, data)
        },
        isMac
      )
      cleanups.push(editing.dispose)
      const previews = attachImagePreview(term, container, {
        readImage: () => api.clipboard.image(),
        label: (n) => latest.current.t.pastedImage(n)
      })
      cleanups.push(previews.dispose)
      const typed = term.onData(editing.type)
      const resized = term.onResize(resizePty)
      const titled = term.onTitleChange((title) => {
        latest.current.onTitleChange?.(tabKey, title)
      })
      cleanups.push(
        () => {
          typed.dispose()
        },
        () => {
          resized.dispose()
        },
        () => {
          titled.dispose()
        }
      )

      try {
        const { cwd: folder, start: startProcess } = latest.current
        const size = { cols: term.cols, rows: term.rows }
        const created = startProcess
          ? await startProcess(size)
          : await api.terminal.create(folder ? { ...size, cwd: folder } : size)
        if (isDisposed()) {
          api.terminal.kill(created.id)
          return
        }
        ptyIdRef.current = created.id
        ptySize.known(size)
        latest.current.onStarted?.(created.id)
        latest.current.onTitleChange?.(tabKey, created.shell.split('/').at(-1) ?? created.shell)
        // The screen may have changed size while the shell was starting.
        resizePty()
        ptySize.flush()
      } catch {
        if (isDisposed()) return
        const { failMessage: failed, t: words } = latest.current
        term.write(`\x1b[31m${failed ?? words.shellFailed}\x1b[0m\r\n`)
        latest.current.onFailed?.()
      }
    })()

    const observer = new ResizeObserver(fitSoon)
    observer.observe(container)

    return () => {
      life.disposed = true
      observer.disconnect()
      cancelAnimationFrame(fitFrame)
      ptySize.dispose()
      for (const cleanup of cleanups) cleanup()
      const id = ptyIdRef.current
      if (id) api.terminal.kill(id)
      ptyIdRef.current = null
      term.dispose()
      termRef.current = null
      fitRef.current = null
    }
  }, [tabKey])

  useEffect(() => {
    const term = termRef.current
    if (term) term.options.theme = xtermTheme(theme, cursorColor)
  }, [theme, cursorColor])

  useEffect(() => {
    const term = termRef.current
    if (!term) return
    term.options.fontSize = fontSize
    term.options.letterSpacing = letterSpacingFor(fontSize)
    const container = containerRef.current
    if (container && container.clientWidth > 0) fitRef.current?.fit()
  }, [fontSize])

  const { fontFamily, lineHeight, cursorStyle, cursorBlink } = look
  useEffect(() => {
    const term = termRef.current
    if (!term) return
    term.options.cursorStyle = cursorStyle
    term.options.cursorInactiveStyle = inactiveStyleFor(cursorStyle)
    term.options.cursorBlink = cursorBlink
  }, [cursorStyle, cursorBlink])

  useEffect(() => {
    let current = true
    void fontReady(latest.current.fontSize, fontFamily).then(() => {
      const term = termRef.current
      if (!current || !term) return
      if (term.options.fontFamily === fontFamily && term.options.lineHeight === lineHeight) return
      term.options.fontFamily = fontFamily
      term.options.lineHeight = lineHeight
      const container = containerRef.current
      if (container && container.clientWidth > 0) fitRef.current?.fit()
    })
    return () => {
      current = false
    }
  }, [fontFamily, lineHeight])

  useEffect(() => {
    if (!active) return
    const container = containerRef.current
    if (container && container.clientWidth > 0) fitRef.current?.fit()
    if (termRef.current && autoFocus) focusUnlessInTabs(termRef.current)
  }, [active, autoFocus])

  const panel =
    label === undefined
      ? { role: 'tabpanel', id: `panel-${tabKey}`, 'aria-labelledby': `tab-${tabKey}` }
      : { role: 'region', 'aria-label': label }

  return (
    <div className={styles.view} data-active={active} hidden={!active} {...panel}>
      <div ref={containerRef} className={styles.screen} />
    </div>
  )
}

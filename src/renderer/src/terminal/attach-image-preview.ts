import type { IBufferLine, Terminal } from '@xterm/xterm'
import type { ClipboardImage } from '@shared/ipc'
import { imageTags, PastedImages, previewBox } from './pasted-images'
import styles from './TerminalView.module.css'

interface ImagePreviewOptions {
  /** The picture on the clipboard, or null when there is none. */
  readImage: () => Promise<ClipboardImage | null>
  /** The preview's description for screen readers. */
  label: (n: number) => string
}

/** Each cell's characters, ' ' when empty, nothing at a wide character's second half. */
function rowCells(line: IBufferLine): (string | undefined)[] {
  const cells: (string | undefined)[] = []
  for (let x = 0; x < line.length; x++) {
    const cell = line.getCell(x)
    cells[x] = cell && cell.getWidth() > 0 ? cell.getChars() || ' ' : undefined
  }
  return cells
}

/**
 * Keeps each picture pasted into this terminal and shows it while the
 * pointer rests on the "[Image #N]" tag Claude Code gave it. The pictures
 * stay in memory and go away with the terminal.
 */
export function attachImagePreview(
  term: Terminal,
  container: HTMLElement,
  { readImage, label }: ImagePreviewOptions
): { dispose: () => void } {
  const images = new PastedImages()

  /** The image tag numbers on the screen (not the scrollback). */
  const tagsOnScreen = (): Set<number> => {
    const buffer = term.buffer.active
    const found = new Set<number>()
    for (let y = buffer.baseY; y < buffer.baseY + term.rows; y++) {
      const line = buffer.getLine(y)
      if (line) for (const tag of imageTags(rowCells(line))) found.add(tag.n)
    }
    return found
  }

  let pastes = 0
  const onPaste = (): void => {
    const seen = tagsOnScreen()
    const paste = ++pastes
    void readImage()
      .then((image) => {
        // Only the last paste counts, and only a picture.
        if (!image || paste !== pastes) return
        images.pasted(image, seen, Date.now())
        images.saw(tagsOnScreen(), Date.now())
      })
      .catch(() => undefined)
  }
  // ⌘V arrives as a paste; Claude Code also reads the clipboard on Ctrl+V.
  const onKey = (event: KeyboardEvent): void => {
    hide()
    if (event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'v') {
      onPaste()
    }
  }
  container.addEventListener('paste', onPaste, true)
  container.addEventListener('keydown', onKey, true)

  const written = term.onWriteParsed(() => {
    if (images.isWaiting(Date.now())) images.saw(tagsOnScreen(), Date.now())
  })

  const preview = document.createElement('div')
  preview.className = styles.imagePreview ?? ''
  preview.hidden = true
  const picture = document.createElement('img')
  picture.draggable = false
  preview.append(picture)
  document.body.append(preview)

  function hide(): void {
    preview.hidden = true
    picture.removeAttribute('src')
  }
  const show = (n: number, event: MouseEvent): void => {
    const image = images.get(n)
    if (!image) return
    const box = previewBox(
      image,
      { x: event.clientX, y: event.clientY },
      { width: window.innerWidth, height: window.innerHeight }
    )
    picture.src = image.dataUrl
    picture.alt = label(n)
    picture.width = box.width
    picture.height = box.height
    preview.style.left = `${String(box.left)}px`
    preview.style.top = `${String(box.top)}px`
    preview.hidden = false
  }

  const links = term.registerLinkProvider({
    provideLinks(y, callback) {
      const line = term.buffer.active.getLine(y - 1)
      const tags = line ? imageTags(rowCells(line)).filter((tag) => images.get(tag.n)) : []
      callback(
        tags.map((tag) => ({
          range: { start: { x: tag.start + 1, y }, end: { x: tag.end, y } },
          text: `[Image #${String(tag.n)}]`,
          // A click still edits the prompt; the tag only shows its picture.
          decorations: { pointerCursor: false, underline: true },
          activate: () => undefined,
          hover: (event: MouseEvent) => {
            show(tag.n, event)
          },
          leave: hide
        }))
      )
    }
  })
  const scrolled = term.onScroll(hide)
  container.addEventListener('mousedown', hide, true)
  window.addEventListener('blur', hide)

  return {
    dispose: () => {
      container.removeEventListener('paste', onPaste, true)
      container.removeEventListener('keydown', onKey, true)
      container.removeEventListener('mousedown', hide, true)
      window.removeEventListener('blur', hide)
      written.dispose()
      links.dispose()
      scrolled.dispose()
      preview.remove()
      images.clear()
    }
  }
}

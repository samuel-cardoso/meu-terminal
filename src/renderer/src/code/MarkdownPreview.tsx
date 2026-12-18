import type { MouseEvent } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import styles from './MarkdownPreview.module.css'

/** Web and mail links open outside the app; anything else stays put. */
const OUTSIDE = /^(https?:|mailto:)/i

const components: Components = {
  a: ({ href, children }) => (
    <a
      href={href}
      title={href}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        // The app's window never follows a link.
        event.preventDefault()
        if (href && OUTSIDE.test(href)) void window.meuTerminal.openExternal(href)
      }}
    >
      {children}
    </a>
  ),
  // Pictures from the web are blocked in the app, so show what they are instead.
  img: ({ alt, src }) => (
    <span className={styles.image} title={typeof src === 'string' ? src : undefined}>
      {alt?.trim() ? alt : 'image'}
    </span>
  )
}

/**
 * A Markdown file as it reads, with GitHub's tables, task lists and
 * strikethrough. Raw HTML in the file is shown as text, never run.
 */
export function MarkdownPreview({
  text,
  fontSize,
  label
}: {
  text: string
  fontSize: number
  label: string
}) {
  return (
    <article className={styles.preview} aria-label={label} style={{ fontSize }} tabIndex={0}>
      <div className={styles.page}>
        <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
          {text}
        </Markdown>
      </div>
    </article>
  )
}

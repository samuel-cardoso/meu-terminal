import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AxeResults, RunOptions } from 'axe-core'
import { _electron as electron, expect, test, type Page } from '@playwright/test'

/**
 * Accessibility review of the main screens, in both themes, at the smallest and
 * largest text sizes: axe-core's WCAG 2.1 A and AA rules, and no text cut off
 * sideways at the window's smallest size.
 */
let userData: string
let home: string

test.beforeEach(async () => {
  userData = await mkdtemp(join(tmpdir(), 'meu-terminal-a11y-'))
  home = await mkdtemp(join(tmpdir(), 'meu-terminal-a11y-home-'))
})

test.afterEach(async () => {
  await rm(userData, { recursive: true, force: true })
  await rm(home, { recursive: true, force: true })
})

async function seed(theme: Theme, size: number): Promise<void> {
  const folder = join(home, 'code', 'aurora-api')
  await mkdir(join(folder, 'src'), { recursive: true })
  const git = (...args: string[]): void => {
    execFileSync('git', args, { cwd: folder, env: { ...process.env, LC_ALL: 'C' } })
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'dev@example.com')
  git('config', 'user.name', 'Example Dev')
  git('config', 'commit.gpgsign', 'false')
  await writeFile(join(folder, 'src', 'index.ts'), 'export const answer = 41\n')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  await writeFile(join(folder, 'src', 'index.ts'), 'export const answer = 42\n')
  await writeFile(join(folder, 'README.md'), '# aurora-api\n')
  await writeFile(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: [
        { id: 'p-aurora', name: 'aurora-api', path: folder, color: 'blue', groupId: null },
        { id: 'p-nebula', name: 'nebula-web', path: home, color: 'purple', groupId: 'g-nebula' }
      ],
      groups: [{ id: 'g-nebula', name: 'Nebula', collapsed: false }],
      activeProjectId: 'p-aurora'
    })
  )
  await writeFile(
    join(userData, 'settings.json'),
    JSON.stringify({
      version: 1,
      theme,
      terminalFontSize: size,
      sidebarOpen: true,
      filesOpen: true,
      diffLayout: 'unified'
    })
  )
}

const axeSource = readFile(require.resolve('axe-core/axe.min.js'), 'utf8')

/** axe-core's WCAG A and AA findings, leaving out the terminal's and editor's own internals. */
async function violations(page: Page): Promise<string[]> {
  // Electron can't open the extra page @axe-core/playwright needs, so run axe-core itself.
  await page.evaluate(await axeSource)
  const options: RunOptions = {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
  }
  const results = await page.evaluate(
    (runOptions) =>
      (
        window as unknown as {
          axe: { run: (context: unknown, options: unknown) => Promise<AxeResults> }
        }
      ).axe.run({ exclude: [['.xterm'], ['.monaco-editor'], ['.monaco-diff-editor']] }, runOptions),
    options
  )
  return results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} (${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join(', ')})`
  )
}

/** Elements whose text runs past their own box sideways and isn't scrollable. */
async function clipped(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = []
    for (const element of document.querySelectorAll<HTMLElement>('button, [role="tab"], label')) {
      if (element.closest('.xterm, .monaco-editor')) continue
      const style = getComputedStyle(element)
      if (style.textOverflow === 'ellipsis') continue
      if (element.offsetParent === null) continue
      // Text kept for screen readers only is clipped on purpose.
      if (element.closest('.visually-hidden') || element.clientWidth <= 1) continue
      if (element.scrollWidth > element.clientWidth + 1 && style.overflowX !== 'visible') {
        found.push(`${element.tagName.toLowerCase()} "${element.textContent.trim()}"`)
      }
    }
    return found
  })
}

// The smallest and largest sizes A− and A+ reach (TERMINAL_FONT_SIZE in src/shared/settings.ts).
const SIZES = [13, 22]
const THEMES = ['dark', 'light'] as const
type Theme = (typeof THEMES)[number]

for (const theme of THEMES) {
  for (const size of SIZES) {
    test(`main screens pass the accessibility rules: ${theme} theme, ${String(size)} px`, async () => {
      test.skip(process.platform === 'win32', 'Uses a POSIX shell')
      await seed(theme, size)
      const args = ['.', `--user-data-dir=${userData}`]
      if (process.env.ELECTRON_DISABLE_SANDBOX === '1') args.push('--no-sandbox')
      const app = await electron.launch({
        args,
        env: { ...process.env, LANG: 'en_US.UTF-8', HOME: home, SHELL: '/bin/sh' }
      })
      const page = await app.firstWindow()
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setContentSize(1024, 640)
      })
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      const tree = page.getByRole('tree', { name: 'File tree' })
      await expect(tree.getByRole('treeitem', { name: /README\.md/ })).toBeVisible({
        timeout: 15_000
      })

      const found: Record<string, string[]> = {}
      const look = async (screen: string): Promise<void> => {
        found[screen] = [...(await violations(page)), ...(await clipped(page))]
      }

      await look('terminal and files')

      await page.getByRole('button', { name: /show plan limits/i }).click()
      await expect(page.getByRole('dialog', { name: 'Plan limits' })).toBeVisible()
      await look('plan limits')
      await page.keyboard.press('Escape')

      await page.getByRole('button', { name: 'Server', exact: true }).click()
      await look('server')
      await page.getByRole('button', { name: /^Agents/ }).click()
      await look('agents')
      await page.getByRole('button', { name: 'Terminal', exact: true }).click()

      await tree.getByRole('treeitem', { name: /^src/ }).click()
      await tree.getByRole('treeitem', { name: /index\.ts/ }).click()
      await expect(page.getByRole('tab', { name: 'index.ts' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
      await look('code tab')

      await page.getByRole('button', { name: 'Edit aurora-api' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await look('project dialog')
      await page.keyboard.press('Escape')

      await app.evaluate(({ Menu }) => {
        Menu.getApplicationMenu()?.getMenuItemById('palette.open')?.click()
      })
      await expect(page.getByRole('dialog', { name: 'Commands and projects' })).toBeVisible()
      await look('palette')
      await page.keyboard.press('Escape')

      // With reduced motion asked for, nothing on screen moves for longer than a blink.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const moving = await page.evaluate(
        () =>
          [...document.querySelectorAll('*')].filter((element) => {
            const style = getComputedStyle(element)
            const longest = (value: string): number =>
              Math.max(...value.split(',').map((part) => parseFloat(part) || 0))
            return (
              longest(style.transitionDuration) > 0.01 || longest(style.animationDuration) > 0.01
            )
          }).length
      )
      found['reduced motion'] = moving > 0 ? [`${String(moving)} elements still move`] : []

      await app.close()
      expect(found).toEqual(Object.fromEntries(Object.keys(found).map((screen) => [screen, []])))
    })
  }
}

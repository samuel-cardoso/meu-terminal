import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'

/**
 * Smoke test for the built app (run `npm run build` first). Each test gets
 * a fresh user data folder so saved settings never leak between runs.
 */
let userData: string
let home: string

async function launch(): Promise<ElectronApplication> {
  const args = ['.', `--user-data-dir=${userData}`]
  // Containers and CI runners often can't use Chromium's sandbox.
  if (process.env.ELECTRON_DISABLE_SANDBOX === '1') args.push('--no-sandbox')
  return electron.launch({
    args,
    // A plain shell in an empty home folder, so the user's own dotfiles never run.
    env: { ...process.env, LANG: 'en_US.UTF-8', HOME: home, SHELL: '/bin/sh' }
  })
}

test.beforeEach(async () => {
  userData = await mkdtemp(join(tmpdir(), 'meu-terminal-e2e-'))
  home = await mkdtemp(join(tmpdir(), 'meu-terminal-home-'))
})

test.afterEach(async () => {
  await rm(userData, { recursive: true, force: true })
  await rm(home, { recursive: true, force: true })
})

test('opens the window and keeps the chosen theme after a restart', async () => {
  let app = await launch()
  let page = await app.firstWindow()

  await expect(page.getByRole('tab', { name: /sh/ })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.getByRole('button', { name: /light theme/i }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await app.close()

  app = await launch()
  page = await app.firstWindow()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await app.close()
})

test('blocks navigation away from the app', async () => {
  const app = await launch()
  const page = await app.firstWindow()
  const before = page.url()

  await page.evaluate(() => {
    window.location.href = 'https://example.com/'
  })
  await page.waitForTimeout(500)
  expect(page.url()).toBe(before)
  await app.close()
})

test('runs commands in a real shell, in tabs', async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  const app = await launch()
  const page = await app.firstWindow()
  await expect(page.getByRole('tab', { name: /sh/ })).toHaveAttribute('aria-selected', 'true')

  // Typing goes to the focused terminal and the shell starts in the home folder.
  await page.locator('.xterm-helper-textarea').first().focus()
  await page.keyboard.type('printf "$TERM_PROGRAM" > first.txt')
  await page.keyboard.press('Enter')
  await expect
    .poll(() => readFile(join(home, 'first.txt'), 'utf8').catch(() => ''))
    .toBe('MeuTerminal')

  await page.getByRole('button', { name: 'New tab' }).click()
  await expect(page.getByRole('tab')).toHaveCount(2)
  await page.keyboard.type('printf second > second.txt')
  await page.keyboard.press('Enter')
  await expect.poll(() => readFile(join(home, 'second.txt'), 'utf8').catch(() => '')).toBe('second')

  // `exit` closes the tab it ran in.
  await page.keyboard.type('exit')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('tab')).toHaveCount(1)
  await app.close()
})

test('adds a project whose terminals start in its folder', async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  const folder = join(home, 'code', 'aurora-api')
  await mkdir(folder, { recursive: true })

  let app = await launch()
  // Answer the folder picker without a real dialog.
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [path] })
  }, folder)
  let page = await app.firstWindow()

  await page.getByRole('button', { name: 'Add project' }).click()
  const form = page.getByRole('dialog', { name: 'New project' })
  await expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('aurora-api')
  await form.getByRole('button', { name: 'Add project' }).click()

  const sidebar = page.getByRole('navigation', { name: 'Projects' })
  await expect(sidebar.getByRole('button', { name: /^aurora-api/ })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await expect(page.getByRole('tab')).toHaveCount(1)
  await page.locator('.xterm-helper-textarea:focus').waitFor()
  await page.keyboard.type('pwd > where.txt')
  await page.keyboard.press('Enter')
  await expect
    .poll(() => readFile(join(folder, 'where.txt'), 'utf8').catch(() => ''))
    .toBe(`${folder}\n`)

  // Control-Tab goes back to the previous project. Playwright's keys skip the
  // native menu, so press its item instead.
  await app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('projects.previous')?.click()
  })
  await expect(sidebar.getByRole('button', { name: /^Home folder/ })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await app.close()

  // The project list survives a restart.
  app = await launch()
  page = await app.firstWindow()
  await expect(
    page.getByRole('navigation', { name: 'Projects' }).getByRole('button', { name: /^aurora-api/ })
  ).toBeVisible()
  await app.close()
})

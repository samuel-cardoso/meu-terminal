import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'

/**
 * Smoke test for the built app (run `npm run build` first). Each test gets
 * a fresh user data folder so saved settings never leak between runs.
 */
let userData: string

async function launch(): Promise<ElectronApplication> {
  const args = ['.', `--user-data-dir=${userData}`]
  // Containers and CI runners often can't use Chromium's sandbox.
  if (process.env.ELECTRON_DISABLE_SANDBOX === '1') args.push('--no-sandbox')
  return electron.launch({ args, env: { ...process.env, LANG: 'en_US.UTF-8' } })
}

test.beforeEach(async () => {
  userData = await mkdtemp(join(tmpdir(), 'meu-terminal-e2e-'))
})

test.afterEach(async () => {
  await rm(userData, { recursive: true, force: true })
})

test('opens the window and keeps the chosen theme after a restart', async () => {
  let app = await launch()
  let page = await app.firstWindow()

  await expect(page.getByRole('heading', { name: 'Meu Terminal' })).toBeVisible()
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

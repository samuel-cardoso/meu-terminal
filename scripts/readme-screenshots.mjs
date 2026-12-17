/**
 * Takes the README screenshots (docs/assets/screenshot-{dark,light}.png)
 * from the built app. Run `npm run screenshots`; on Linux wrap it in
 * `xvfb-run -a`. The session shown is fictional (scripts/demo-session.sh).
 */
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron } from '@playwright/test'

const root = join(import.meta.dirname, '..')

async function shoot(theme) {
  const userData = mkdtempSync(join(tmpdir(), 'meu-terminal-shot-'))
  const home = mkdtempSync(join(tmpdir(), 'meu-terminal-home-'))
  copyFileSync(join(root, 'scripts/demo-session.sh'), join(home, 'demo.sh'))
  const args = [root, `--user-data-dir=${userData}`]
  if (process.platform === 'linux') args.push('--no-sandbox')
  const app = await electron.launch({
    args,
    env: { ...process.env, HOME: home, SHELL: '/bin/sh', LANG: 'en_US.UTF-8', PS1: '' }
  })
  try {
    const page = await app.firstWindow()
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1180, 720)
    })
    if (theme === 'light') await page.getByRole('button', { name: /light theme/i }).click()
    await page.waitForTimeout(800)

    const run = async (command) => {
      await page.keyboard.type(command)
      await page.keyboard.press('Enter')
    }
    // Two more tabs with titles set the way any program can (OSC 0).
    for (const title of ['nebula-web — npm run dev', 'orbit-cli']) {
      await page.getByRole('button', { name: 'New tab' }).click()
      await page.waitForTimeout(500)
      await run(`printf '\\033]0;${title}\\007'; clear`)
    }
    await page.getByRole('tab').first().click()
    await page.waitForTimeout(300)
    await page.locator('.xterm-helper-textarea').first().focus()
    await run(`printf '\\033]0;aurora-api\\007'; clear; sh ~/demo.sh`)
    await page.waitForTimeout(1200)

    // Show the macOS layout (traffic lights on the left) whatever the host OS.
    await page.evaluate(() => {
      const bar = document.querySelector('header')
      if (bar) bar.dataset.platform = 'darwin'
      const lights = document.createElement('div')
      lights.style.cssText = 'position:fixed;left:14px;top:14px;display:flex;gap:8px'
      for (const color of ['#FF5F57', '#FEBC2E', '#28C840']) {
        const dot = document.createElement('span')
        dot.style.cssText = `width:12px;height:12px;border-radius:50%;background:${color}`
        lights.append(dot)
      }
      document.body.append(lights)
    })
    await page.waitForTimeout(200)
    await page.screenshot({ path: join(root, `docs/assets/screenshot-${theme}.png`) })
  } finally {
    await app.close()
    rmSync(userData, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
}

await shoot('dark')
await shoot('light')

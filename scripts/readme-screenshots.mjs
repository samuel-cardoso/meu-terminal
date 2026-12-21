/**
 * Takes the README screenshots (docs/assets/screenshot-{dark,light,server,code,agents,palette,limits}.png)
 * from the built app. Run `npm run screenshots`; on Linux wrap it in
 * `xvfb-run -a`. The session and the projects shown are fictional
 * (scripts/demo-session.sh, scripts/demo/agent.cjs and the list below).
 */
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron } from '@playwright/test'

const root = join(import.meta.dirname, '..')

/** A made-up project list; every folder is created in a throwaway home. */
function demoProjects(home) {
  const project = (id, name, color, groupId = null) => {
    const path = join(home, 'code', name)
    mkdirSync(path, { recursive: true })
    return { id, name, path, color, groupId }
  }
  return {
    version: 1,
    projects: [
      { ...project('p-aurora', 'aurora-api', 'blue'), serverCommand: 'sh ~/demo-server.sh' },
      project('p-orbit', 'orbit-cli', 'orange'),
      project('p-nebula-web', 'nebula-web', 'purple', 'g-nebula'),
      project('p-nebula-docs', 'nebula-docs', 'teal', 'g-nebula'),
      project('p-comet', 'comet-mobile', 'pink', 'g-labs'),
      project('p-pulsar', 'pulsar-bot', 'green', 'g-labs')
    ],
    groups: [
      { id: 'g-nebula', name: 'Nebula', collapsed: false },
      { id: 'g-labs', name: 'Labs', collapsed: true }
    ],
    activeProjectId: 'p-aurora'
  }
}

const demoFile = (name) => readFileSync(join(root, 'scripts/demo', name), 'utf8')

/** A small made-up repository with a few uncommitted changes, for the file panel. */
function demoRepo(folder) {
  const write = (path, text) => {
    mkdirSync(join(folder, path, '..'), { recursive: true })
    writeFileSync(join(folder, path), text)
  }
  const git = (...args) =>
    execFileSync('git', args, { cwd: folder, env: { ...process.env, LC_ALL: 'C' } })
  const lines = (n) => Array.from({ length: n }, (_, i) => `// line ${String(i)}`).join('\n') + '\n'
  write('package.json', '{ "name": "aurora-api", "scripts": { "dev": "vite" } }\n')
  write('README.md', '# aurora-api\n')
  write('tsconfig.json', '{}\n')
  write('.env.example', 'PORT=5173\n')
  write('docs/api.md', lines(30))
  write('src/index.ts', lines(12))
  write('src/routes/orbits.ts', demoFile('orbits.before.ts.txt'))
  write('src/routes/health.ts', lines(8))
  write('src/lib/telemetry.ts', lines(20))
  write('src/lib/telemetry.test.ts', lines(14))
  write('src/lib/stars.ts', lines(18))
  write('src/lib/stars.test.ts', lines(10))
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git(
    '-c',
    'user.email=dev@example.com',
    '-c',
    'user.name=Example Dev',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-q',
    '-m',
    'init'
  )
  // The same changes the demo session's `git status` shows.
  write('src/routes/orbits.ts', demoFile('orbits.after.ts.txt'))
  write('src/routes/orbits.test.ts', lines(24))
  write('docs/launch-notes.md', lines(9))
}

/** Writes the shortcuts on screen as macOS does, to match the macOS window. */
const macKeys = () => {
  for (const kbd of document.querySelectorAll('kbd')) {
    const text = kbd.textContent ?? ''
    if (!text.startsWith('Ctrl+')) continue
    if (text === 'Ctrl+Tab') {
      kbd.textContent = '⌃ Tab'
      continue
    }
    const keys = text.split('+')
    const key = (keys.at(-1) ?? '').replace('-', '−')
    // Off the Mac, letter shortcuts gain Shift (and Shift ones gain Alt).
    const letter = /^[A-Z]$/.test(key)
    const has = (name) => keys.slice(0, -1).includes(name)
    const shift = letter ? has('Alt') && has('Shift') : has('Shift')
    const alt = letter ? has('Alt') && !has('Shift') : has('Alt')
    kbd.textContent = `${alt ? '⌥' : ''}${shift ? '⇧' : ''}⌘${key}`
  }
}

/**
 * Made-up plan limits: a Codex session log, and what Claude Code would pass
 * the status line bridge, with the bridge set up in its settings.
 */
function demoUsage(home, userData) {
  const now = Math.round(Date.now() / 1000)
  const day = join(home, '.codex', 'sessions', '2026', '12', '18')
  mkdirSync(day, { recursive: true })
  const codex = [
    { type: 'turn_context', payload: { model: 'codex-demo' } },
    {
      timestamp: new Date(Date.now() - 20 * 60_000).toISOString(),
      type: 'event_msg',
      payload: {
        type: 'token_count',
        rate_limits: {
          primary: { used_percent: 91, window_minutes: 300, resets_at: now + 47 * 60 },
          secondary: { used_percent: 44, window_minutes: 10080, resets_at: now + 4 * 86_400 }
        }
      }
    }
  ]
  writeFileSync(
    join(day, 'rollout-limits.jsonl'),
    codex.map((line) => JSON.stringify(line)).join('\n')
  )
  mkdirSync(join(userData, 'agent-status'))
  writeFileSync(
    join(userData, 'agent-status', 'claude.json'),
    JSON.stringify({
      model: { id: 'claude-lyra-3', display_name: 'Lyra' },
      rate_limits: {
        five_hour: { used_percentage: 38, resets_at: now + 2 * 3600 + 10 * 60 },
        seven_day: { used_percentage: 72, resets_at: now + 2 * 86_400 + 5 * 3600 }
      }
    })
  )
  const script = join(userData, 'bin', 'claude-statusline.sh').replaceAll("'", `'\\''`)
  mkdirSync(join(home, '.claude'))
  writeFileSync(
    join(home, '.claude', 'settings.json'),
    JSON.stringify({ statusLine: { type: 'command', command: `'${script}'` } })
  )
}

async function shoot(theme) {
  const userData = mkdtempSync(join(tmpdir(), 'meu-terminal-shot-'))
  const home = mkdtempSync(join(tmpdir(), 'meu-terminal-home-'))
  copyFileSync(join(root, 'scripts/demo-session.sh'), join(home, 'demo.sh'))
  copyFileSync(join(root, 'scripts/demo-server.sh'), join(home, 'demo-server.sh'))
  writeFileSync(join(userData, 'projects.json'), JSON.stringify(demoProjects(home)))
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ version: 1, theme }))
  // Stand-ins for Claude Code and Codex, for the Agents view.
  mkdirSync(join(home, 'bin'))
  for (const name of ['claude', 'codex']) {
    copyFileSync(join(root, 'scripts/demo/agent.cjs'), join(home, 'bin', name))
    chmodSync(join(home, 'bin', name), 0o755)
  }
  demoRepo(join(home, 'code', 'aurora-api'))
  demoUsage(home, userData)
  const args = [root, `--user-data-dir=${userData}`]
  if (process.platform === 'linux') args.push('--no-sandbox')
  const app = await electron.launch({
    args,
    env: { ...process.env, HOME: home, SHELL: '/bin/sh', LANG: 'en_US.UTF-8', PS1: '' }
  })
  try {
    const page = await app.firstWindow()
    // The page takes its language from navigator.languages, which on macOS is
    // the system's whatever --lang says; pin English and load the page again.
    await app.context().addInitScript(() => {
      Object.defineProperty(navigator, 'languages', { get: () => ['en-US'] })
    })
    await page.reload()
    await page.waitForLoadState('domcontentloaded')
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 820)
    })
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
    // Open the changed folders in the file panel.
    const tree = page.getByRole('tree', { name: 'File tree' })
    await tree.getByRole('treeitem', { name: /^src ?,/ }).click()
    await tree.getByRole('treeitem', { name: /^routes ?,/ }).click()
    await tree.getByRole('treeitem', { name: /^orbits\.ts ?,/ }).click()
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
    await page.evaluate(macKeys)
    await page.waitForTimeout(200)
    await page.screenshot({ path: join(root, `docs/assets/screenshot-${theme}.png`) })

    // The server next to the terminal (Split), once, in the dark theme.
    if (theme === 'dark') {
      await page.getByRole('button', { name: 'Split', exact: true }).click()
      await page.getByRole('button', { name: 'Start', exact: true }).click()
      await page.getByRole('button', { name: /^Open http/ }).waitFor()
      await page.waitForTimeout(600)
      await page.screenshot({ path: join(root, 'docs/assets/screenshot-server.png') })

      // The changed file, side by side with the last commit.
      await page.getByRole('button', { name: 'Terminal', exact: true }).click()
      await page.getByRole('tab', { name: 'orbits.ts' }).click()
      await page.getByRole('button', { name: 'Side by side' }).click()
      await page.locator('.monaco-diff-editor').waitFor()
      // Move off the button so its tooltip stays out of the picture.
      await page.mouse.move(700, 600)
      await page.waitForTimeout(1200)
      await page.screenshot({ path: join(root, 'docs/assets/screenshot-code.png') })

      // Two agents at work in the project, one waiting for an answer.
      await page.getByRole('tab').first().click()
      for (const [title, agent] of [
        ['claude', 'claude'],
        ['codex', 'codex']
      ]) {
        await page.getByRole('button', { name: 'New tab' }).click()
        await page.waitForTimeout(1500)
        await run(`printf '\\033]0;${title}\\007'; clear; "$HOME/bin/${agent}"`)
        await page.waitForTimeout(1000)
      }
      await page.getByRole('button', { name: /^Agents ?, 1 agent waiting/ }).waitFor()
      await page.getByRole('button', { name: /^Agents/ }).click()
      await page.mouse.move(700, 600)
      await page
        .getByRole('button', { name: /^Codex/ })
        .first()
        .waitFor()
      await page.waitForTimeout(1200)
      await page.screenshot({ path: join(root, 'docs/assets/screenshot-agents.png') })

      // ⌘K over the terminal: projects, then every command with its shortcut.
      await page.getByRole('button', { name: 'Terminal', exact: true }).click()
      await page.getByRole('tab').first().click()
      await app.evaluate(({ Menu }) => {
        Menu.getApplicationMenu()?.getMenuItemById('palette.open')?.click()
      })
      await page.getByRole('dialog', { name: 'Commands and projects' }).waitFor()
      await page.keyboard.press('ArrowDown')
      await page.evaluate(macKeys)
      await page.waitForTimeout(400)
      await page.screenshot({ path: join(root, 'docs/assets/screenshot-palette.png') })

      // The plan limits panel, open from the status bar.
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /Show plan limits$/ }).click()
      await page.getByRole('dialog', { name: 'Plan limits' }).waitFor()
      await page.waitForTimeout(300)
      await page.screenshot({ path: join(root, 'docs/assets/screenshot-limits.png') })
    }
  } finally {
    await app.close()
    rmSync(userData, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
}

await shoot('dark')
await shoot('light')

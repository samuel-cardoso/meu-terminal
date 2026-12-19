import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { connect } from 'node:net'
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'

/**
 * Smoke test for the built app (run `npm run build` first). Each test gets
 * a fresh user data folder so saved settings never leak between runs.
 */
let userData: string
let home: string

async function launch(shell = '/bin/sh'): Promise<ElectronApplication> {
  const args = ['.', `--user-data-dir=${userData}`]
  // Containers and CI runners often can't use Chromium's sandbox.
  if (process.env.ELECTRON_DISABLE_SANDBOX === '1') args.push('--no-sandbox')
  return electron.launch({
    args,
    // A plain shell in an empty home folder, so the user's own dotfiles never run.
    env: { ...process.env, LANG: 'en_US.UTF-8', HOME: home, SHELL: shell }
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

  // The first launch on a fresh machine is the slowest one.
  await expect(page.getByRole('tab', { name: /sh/ })).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  // Theme lives in Settings and the menu now.
  await app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('theme.toggle')?.click()
  })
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

  await app.close()

  // The project list survives a restart.
  app = await launch()
  page = await app.firstWindow()
  await expect(
    page.getByRole('navigation', { name: 'Projects' }).getByRole('button', { name: /^aurora-api/ })
  ).toBeVisible()
  await app.close()
})

/** A fake dev server: it listens, starts a child that listens too, and prints its address. */
const DEV_SERVER = `
const { createServer } = require('node:http')
const { spawn } = require('node:child_process')
const { writeFileSync } = require('node:fs')
const child = spawn(process.execPath, ['-e', \`
  const s = require('node:http').createServer((q, r) => r.end('child'))
  s.listen(0, '127.0.0.1', () => process.stdout.write(String(s.address().port)))
\`], { stdio: ['ignore', 'pipe', 'inherit'] })
child.stdout.once('data', (childPort) => {
  const server = createServer((q, r) => r.end('ok'))
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port
    writeFileSync('state.json', JSON.stringify({ pid: process.pid, port, childPid: child.pid, childPort: Number(childPort) }))
    console.log('  ready')
    console.log('  Local:   http://localhost:' + port + '/')
  })
})
`

interface DevState {
  pid: number
  port: number
  childPid: number
  childPort: number
}

const isListening = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => {
      resolve(false)
    })
  })

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

test("runs two projects' servers together and stops them without leftovers", async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  const names = ['nebula-web', 'comet-mobile']
  const folders = names.map((name) => join(home, 'code', name))
  for (const [index, folder] of folders.entries()) {
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'server.js'), DEV_SERVER)
    await writeFile(
      join(folder, 'package.json'),
      JSON.stringify({ name: names[index], scripts: { dev: 'node server.js' } })
    )
  }
  await writeFile(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: names.map((name, index) => ({
        id: `p${String(index)}`,
        name,
        path: folders[index],
        color: index === 0 ? 'purple' : 'pink',
        groupId: null
      })),
      groups: [],
      activeProjectId: 'p0'
    })
  )

  const app = await launch()
  const page = await app.firstWindow()
  const sidebar = page.getByRole('navigation', { name: 'Projects' })
  const states: DevState[] = []

  for (const [index, name] of names.entries()) {
    await sidebar.getByRole('button', { name: new RegExp(`^${name}`) }).click()
    await page.getByRole('button', { name: 'Server', exact: true }).click()
    // The command comes from package.json.
    await expect(page.getByRole('textbox', { name: 'Server command' })).toHaveValue('npm run dev')
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(
      page.getByRole('status').filter({ visible: true, hasText: /^Running$/ })
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: /^Open http:\/\/localhost:\d+\/ in the browser$/ })
    ).toBeVisible({ timeout: 20_000 })
    const folder = folders[index] ?? ''
    const state = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8')) as DevState
    expect(await isListening(state.port)).toBe(true)
    expect(await isListening(state.childPort)).toBe(true)
    states.push(state)
  }

  // Both run at once, and the list shows it.
  await expect(sidebar.getByRole('button', { name: /server running/ })).toHaveCount(2)
  for (const state of states) expect(await isListening(state.port)).toBe(true)

  // Stop the one on screen with its button and the other with ⌘⇧R from its page.
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await sidebar.getByRole('button', { name: new RegExp(`^${names[0] ?? ''}`) }).click()
  await app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('server.startStop')?.click()
  })
  await expect(sidebar.getByRole('button', { name: /server running/ })).toHaveCount(0, {
    timeout: 15_000
  })

  for (const state of states) {
    await expect.poll(() => isListening(state.port)).toBe(false)
    await expect.poll(() => isListening(state.childPort)).toBe(false)
    await expect.poll(() => isAlive(state.pid)).toBe(false)
    await expect.poll(() => isAlive(state.childPid)).toBe(false)
  }
  await app.close()
})

test('shows the files and keeps git changes current as files change', async () => {
  const folder = join(home, 'code', 'orbit-cli')
  await mkdir(join(folder, 'src', 'commands'), { recursive: true })
  const git = (...args: string[]): void => {
    execFileSync('git', args, { cwd: folder, env: { ...process.env, LC_ALL: 'C' } })
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'dev@example.com')
  git('config', 'user.name', 'Example Dev')
  git('config', 'commit.gpgsign', 'false')
  await writeFile(join(folder, '.gitignore'), 'dist/\n')
  await writeFile(join(folder, 'README.md'), '# orbit-cli\n')
  await writeFile(join(folder, 'src', 'index.ts'), 'export const run = () => 1\n')
  await writeFile(join(folder, 'src', 'commands', 'launch.ts'), 'export {}\n')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  await mkdir(join(folder, 'dist'))
  await writeFile(join(folder, 'dist', 'bundle.js'), 'ignored')
  await writeFile(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: [{ id: 'p-orbit', name: 'orbit-cli', path: folder, color: 'teal', groupId: null }],
      groups: [],
      activeProjectId: 'p-orbit'
    })
  )

  const app = await launch()
  const page = await app.firstWindow()
  const panel = page.getByRole('complementary', { name: 'Project files' })
  const tree = panel.getByRole('tree', { name: 'File tree' })
  // Ignored files stay out; folders come first.
  await expect(tree.getByRole('treeitem')).toHaveText([/src$/, /\.gitignore$/, /README\.md$/])
  await expect(page.getByRole('contentinfo', { name: 'Status' })).toContainText('main')

  // Edits, new files and deletions show up on their own, with git's letters.
  await writeFile(join(folder, 'src', 'index.ts'), 'export const run = () => 2\nexport {}\n')
  await writeFile(join(folder, 'src', 'commands', 'dock.ts'), 'a\nb\nc\n')
  await unlink(join(folder, 'README.md'))
  const src = tree.getByRole('treeitem', { name: /^src/ })
  await expect(src).toHaveAccessibleName(/2 changed files/, { timeout: 10_000 })
  await src.click()
  await tree.getByRole('treeitem', { name: /^commands/ }).click()
  const expected = [
    /^src/,
    /^commands/,
    // The name is the visible file name, then the details kept for screen readers.
    /^dock\.ts ?, new, 3 lines added, 0 removed$/,
    /^launch\.ts/,
    /^index\.ts ?, modified, 2 lines added, 1 removed$/,
    /^\.gitignore/,
    /^README\.md ?, deleted, 0 lines added, 1 removed$/
  ]
  await expect(tree.getByRole('treeitem')).toHaveCount(expected.length)
  for (const [index, name] of expected.entries()) {
    await expect(tree.getByRole('treeitem').nth(index)).toHaveAccessibleName(name)
  }

  // Committing clears the marks, and the deleted file leaves the tree.
  git('add', '-A')
  git('commit', '-q', '-m', 'update')
  await expect(tree.getByRole('treeitem', { name: /^README\.md/ })).toHaveCount(0, {
    timeout: 10_000
  })
  await expect(tree.getByRole('treeitem', { name: /^index\.ts/ })).toHaveAccessibleName(
    /^index\.ts ?$/
  )

  // ⌘E hides and shows the panel.
  const menu = (id: string) =>
    app.evaluate(({ Menu }, command) => {
      Menu.getApplicationMenu()?.getMenuItemById(command)?.click()
    }, id)
  await menu('files.toggle')
  await expect(panel).toBeHidden()
  await menu('files.toggle')
  await expect(panel).toBeVisible()
  await app.close()
})

test('opens a file in a code tab, saves edits on its own and follows the disk', async () => {
  const folder = join(home, 'code', 'aurora-api')
  await mkdir(join(folder, 'src'), { recursive: true })
  const git = (...args: string[]): void => {
    execFileSync('git', args, { cwd: folder, env: { ...process.env, LC_ALL: 'C' } })
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'dev@example.com')
  git('config', 'user.name', 'Example Dev')
  git('config', 'commit.gpgsign', 'false')
  const file = join(folder, 'src', 'answer.ts')
  await writeFile(file, 'export const answer = 41\n')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  await writeFile(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: [
        { id: 'p-aurora', name: 'aurora-api', path: folder, color: 'blue', groupId: null }
      ],
      groups: [],
      activeProjectId: 'p-aurora'
    })
  )
  const menu = (id: string) =>
    app.evaluate(({ Menu }, command) => {
      Menu.getApplicationMenu()?.getMenuItemById(command)?.click()
    }, id)

  const app = await launch()
  const page = await app.firstWindow()
  const tree = page.getByRole('tree', { name: 'File tree' })
  await tree.getByRole('treeitem', { name: 'src' }).click()
  await tree.getByRole('treeitem', { name: 'answer.ts' }).click()

  await expect(page.getByRole('tab', { name: 'answer.ts' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  // The code is always shown against the last commit; this is the side you type in.
  const lines = page.locator('.modified-in-monaco-diff-editor .view-lines:not(.line-delete)')
  await expect(lines).toContainText('export const answer = 41', { timeout: 15_000 })

  // Typing saves on its own, a moment after the last key.
  await lines.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('export const next = 42')
  await expect
    .poll(() => readFile(file, 'utf8'), { timeout: 10_000 })
    .toBe('export const answer = 41\nexport const next = 42')
  const status = page.getByRole('contentinfo', { name: 'Status' })
  await expect(status).toContainText('Saved automatically')
  await expect(status).toContainText('Ln 2, Col 23')

  // The file now differs from the last commit, so it can be shown side by side.
  const sideBySide = page.getByRole('button', { name: 'Side by side' })
  await expect(sideBySide).toHaveAttribute('aria-pressed', 'false', { timeout: 10_000 })
  await sideBySide.click()
  await expect(sideBySide).toHaveAttribute('aria-pressed', 'true')
  await menu('code.toggleSideBySide')
  await expect(sideBySide).toHaveAttribute('aria-pressed', 'false')

  // Another program changes the file: once typing has stopped, the tab follows.
  await page.waitForTimeout(2_500)
  await writeFile(file, 'export const answer = 43\n')
  await expect(lines).toContainText('export const answer = 43', { timeout: 10_000 })

  // Text typed just before quitting still reaches the disk.
  await lines.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('// last words')
  await app.close()
  expect(await readFile(file, 'utf8')).toBe('export const answer = 43\n// last words')
})

/**
 * A stand-in for Claude Code: it logs a session where it edits a file, asks
 * for approval like the real one, and writes down what it was answered.
 */
const FAKE_CLAUDE = String.raw`#!/usr/bin/env node
const fs = require('node:fs')
const path = require('node:path')
const cwd = fs.realpathSync(process.cwd())
const home = process.env.HOME
const dir = path.join(home, '.claude', 'projects', cwd.replace(/[^A-Za-z0-9]/g, '-'))
fs.mkdirSync(dir, { recursive: true })
const file = path.join(cwd, 'src', 'answer.ts')
const at = new Date().toISOString()
const lines = [
  { type: 'user', timestamp: at, message: { role: 'user', content: 'Bump the answer to 42' } },
  {
    type: 'assistant',
    timestamp: at,
    message: {
      role: 'assistant',
      content: [{ type: 'tool_use', name: 'Edit', input: { file_path: file } }]
    }
  }
]
fs.writeFileSync(path.join(dir, 'session.jsonl'), lines.map((line) => JSON.stringify(line)).join('\n') + '\n')
fs.writeFileSync(file, 'export const answer = 42\n')
process.stdout.write('Edit src/answer.ts\r\nDo you want to make this edit to answer.ts?\r\n> 1. Yes\r\n')
process.stdin.once('data', (data) => {
  fs.writeFileSync(path.join(home, 'answer.txt'), JSON.stringify(data.toString()))
  process.stdout.write('Done.\r\n')
})
setInterval(() => undefined, 1000)
`

test('shows an agent at work and answers its question without leaving the view', async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  const folder = join(home, 'code', 'aurora-api')
  await mkdir(join(folder, 'src'), { recursive: true })
  const git = (...args: string[]): void => {
    execFileSync('git', args, { cwd: folder, env: { ...process.env, LC_ALL: 'C' } })
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'dev@example.com')
  git('config', 'user.name', 'Example Dev')
  git('config', 'commit.gpgsign', 'false')
  await writeFile(join(folder, 'src', 'answer.ts'), 'export const answer = 41\n')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  await mkdir(join(home, 'bin'))
  await writeFile(join(home, 'bin', 'claude'), FAKE_CLAUDE)
  await chmod(join(home, 'bin', 'claude'), 0o755)
  await writeFile(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: [
        { id: 'p-aurora', name: 'aurora-api', path: folder, color: 'blue', groupId: null }
      ],
      groups: [],
      activeProjectId: 'p-aurora'
    })
  )

  const app = await launch()
  const page = await app.firstWindow()
  // A window opened in the background (as on CI's macOS) may not hold focus yet.
  await page.locator('.xterm-helper-textarea').first().focus()
  // A login shell may set its own PATH, so call it by its full path.
  await page.keyboard.type('"$HOME/bin/claude"')
  await page.keyboard.press('Enter')

  // The Agents button counts who waits for an answer.
  const agentsButton = page.getByRole('button', { name: /^Agents ?, 1 agent waiting for you/ })
  await expect(agentsButton).toBeVisible({ timeout: 15_000 })
  await agentsButton.click()

  const view = page.getByRole('region', { name: 'Agents of aurora-api' })
  await expect(view.getByRole('button', { name: /Claude Code ?, waiting for you/ })).toBeVisible()
  await expect(view).toContainText('Do you want to make this edit to answer.ts?')
  await expect(view).toContainText('Bump the answer to 42')

  // s says yes, right from the view: the agent gets Enter.
  await page.keyboard.press('s')
  await expect
    .poll(() => readFile(join(home, 'answer.txt'), 'utf8').catch(() => ''), { timeout: 10_000 })
    .toBe(JSON.stringify('\n'))
  await expect(view.getByRole('button', { name: /Claude Code ?, (working|idle)/ })).toBeVisible({
    timeout: 10_000
  })

  // The file it changed opens with its changes, and leads back to the view.
  await view.getByRole('button', { name: 'src/answer.ts', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'answer.ts' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await expect(page.getByText('by Claude Code').first()).toBeVisible()
  await expect(page.locator('.monaco-diff-editor')).toBeVisible({ timeout: 15_000 })
  await expect(
    page.getByRole('tree', { name: 'File tree' }).getByRole('treeitem', { name: /answer\.ts/ })
  ).toHaveAccessibleName(/by Claude Code/)
  await page.getByRole('button', { name: 'Back to the agents' }).click()
  await expect(view).toBeVisible()
  await app.close()
})

test('saves the session by itself and opens with it after a restart', async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  const folder = join(home, 'code', 'nebula-web')
  await mkdir(join(folder, 'src', 'pages'), { recursive: true })
  await writeFile(join(folder, 'README.md'), '# nebula-web\n')
  await writeFile(join(folder, 'src', 'index.ts'), 'export const start = () => 1\n')
  await writeFile(join(folder, 'src', 'pages', 'home.ts'), 'export {}\n')
  await writeFile(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: [
        { id: 'p-nebula', name: 'nebula-web', path: folder, color: 'purple', groupId: null }
      ],
      groups: [],
      activeProjectId: 'p-nebula'
    })
  )
  let app = await launch()
  const menu = (id: string) =>
    app.evaluate(({ Menu }, command) => {
      Menu.getApplicationMenu()?.getMenuItemById(command)?.click()
    }, id)
  let page = await app.firstWindow()
  // Nothing to set up: no session box, no "Open like this".
  await expect(page.getByRole('region', { name: 'Session' })).toHaveCount(0)

  // A second shell that moves into src, an open folder, the split view and a
  // file opened from ⌘K.
  await expect(page.getByRole('tab')).toHaveCount(1)
  await menu('tabs.new')
  await expect(page.getByRole('tab')).toHaveCount(2)
  await page.locator('.xterm-helper-textarea:focus').waitFor()
  await page.keyboard.type('cd src')
  await page.keyboard.press('Enter')
  const tree = page.getByRole('tree', { name: 'File tree' })
  await tree.getByRole('treeitem', { name: 'src' }).click()
  await expect(tree.getByRole('treeitem', { name: 'pages' })).toBeVisible()
  await menu('view.split')
  await menu('palette.open')
  const palette = page.getByRole('dialog', { name: 'Commands and projects' })
  await palette.getByRole('combobox').fill('index')
  await expect(palette.getByRole('option', { name: /^index\.ts/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('tab', { name: 'index.ts' })).toHaveAttribute('aria-selected', 'true')
  // The session saves itself a moment after things change, shells' folders
  // included.
  const sessionFile = join(userData, 'session.json')
  const srcFolder = await realpath(join(folder, 'src'))
  await expect
    .poll(async () => {
      const saved = JSON.parse(await readFile(sessionFile, 'utf8').catch(() => '{}')) as {
        session?: {
          projects?: { id: string | null; view: string; tabs: { kind: string; cwd?: string }[] }[]
        }
      }
      const project = saved.session?.projects?.find((candidate) => candidate.id === 'p-nebula')
      if (!project) return 'nothing saved'
      const cwds = await Promise.all(
        project.tabs.map(async (tab) => (tab.cwd ? realpath(tab.cwd).catch(() => tab.cwd) : null))
      )
      return `${project.view} ${project.tabs.map((tab) => tab.kind).join(',')} ${String(cwds.includes(srcFolder))}`
    })
    .toBe('split terminal,terminal,file true')
  await app.close()

  app = await launch()
  page = await app.firstWindow()
  await expect(page.getByRole('tab')).toHaveCount(3)
  await expect(page.getByRole('tab', { name: 'index.ts' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: /^Split/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(
    page.getByRole('tree', { name: 'File tree' }).getByRole('treeitem', { name: 'pages' })
  ).toBeVisible()

  // The second shell opened in the folder it was in.
  await page.getByRole('tab').nth(1).click()
  await page.locator('.xterm-helper-textarea:focus').waitFor()
  await page.keyboard.type('pwd > where.txt')
  await page.keyboard.press('Enter')
  // macOS keeps temporary folders behind a link (/var is /private/var), so
  // compare the real paths.
  const expected = await realpath(join(folder, 'src'))
  await expect
    .poll(async () => {
      const text = await readFile(join(folder, 'src', 'where.txt'), 'utf8').catch(() => '')
      return text === '' ? '' : realpath(text.trim()).catch(() => text)
    })
    .toBe(expected)

  await app.close()
})

test('takes the home folder off the list and brings it back from the palette', async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  const folder = join(home, 'code', 'orbit')
  await mkdir(folder, { recursive: true })
  await writeFile(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: [{ id: 'p-orbit', name: 'orbit', path: folder, color: 'teal', groupId: null }],
      groups: [],
      activeProjectId: null
    })
  )
  let app = await launch()
  let page = await app.firstWindow()
  const list = () => page.getByRole('navigation', { name: 'Projects' })
  await expect(list().getByRole('button', { name: /^Home folder/ })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await list().getByRole('button', { name: 'Edit Home folder' }).click()
  await page
    .getByRole('dialog', { name: 'Home folder' })
    .getByRole('button', { name: 'Remove from list' })
    .click()
  await expect(list().getByRole('button', { name: /^Home folder/ })).toHaveCount(0)
  await expect(list().getByRole('button', { name: /^orbit/ })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await expect
    .poll(async () => {
      const saved = JSON.parse(await readFile(join(userData, 'projects.json'), 'utf8')) as {
        homeHidden?: boolean
      }
      return saved.homeHidden
    })
    .toBe(true)
  await app.close()

  // It stays off the list after a restart, until it's opened from ⌘K.
  app = await launch()
  page = await app.firstWindow()
  await expect(list().getByRole('button', { name: /^orbit/ })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await expect(list().getByRole('button', { name: /^Home folder/ })).toHaveCount(0)
  await app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('palette.open')?.click()
  })
  const palette = page.getByRole('dialog', { name: 'Commands and projects' })
  await palette.getByRole('combobox').fill('Home')
  await expect(palette.getByRole('option', { name: /^Home folder/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(list().getByRole('button', { name: /^Home folder/ })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await app.close()
})

test('shows Codex and Claude Code plan limits in the status bar', async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  // A Codex session log, as Codex writes it.
  const day = join(home, '.codex', 'sessions', '2026', '12', '18')
  await mkdir(day, { recursive: true })
  const inAnHour = Math.round(Date.now() / 1000) + 3600
  await writeFile(
    join(day, 'rollout-test.jsonl'),
    [
      { type: 'turn_context', payload: { model: 'codex-test' } },
      {
        timestamp: new Date().toISOString(),
        type: 'event_msg',
        payload: {
          type: 'token_count',
          rate_limits: {
            primary: { used_percent: 75, window_minutes: 300, resets_at: inAnHour },
            secondary: { used_percent: 20, window_minutes: 10080, resets_at: inAnHour + 86_400 }
          }
        }
      }
    ]
      .map((line) => JSON.stringify(line))
      .join('\n')
  )

  const app = await launch()
  const page = await app.firstWindow()
  const chip = page.getByRole('button', { name: /Show plan limits$/ })
  await expect(chip).toHaveAccessibleName(
    'Codex, codex-test, 5-hour session 75% used, Week 20% used. Show plan limits'
  )
  await expect(chip.getByText('5h 75%')).toHaveAttribute('data-level', 'warn')

  // Setting up Claude Code asks first, then changes its settings.
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = () => Promise.resolve({ response: 0, checkboxChecked: false })
  })
  await chip.click()
  const panel = page.getByRole('dialog', { name: 'Plan limits' })
  await panel.getByRole('button', { name: 'Set up' }).click()
  await expect(panel.getByRole('button', { name: 'Undo setup' })).toBeVisible()
  const settingsFile = join(home, '.claude', 'settings.json')
  const settings = JSON.parse(await readFile(settingsFile, 'utf8')) as {
    statusLine?: { command: string }
  }
  const command = settings.statusLine?.command ?? ''
  expect(command).toContain('claude-statusline.sh')

  // What Claude Code would pass the status line, inside one of our shells.
  await page.keyboard.press('Escape')
  await page.locator('.xterm-helper-textarea').first().focus()
  const status = JSON.stringify({
    model: { id: 'claude-lyra-3', display_name: 'Lyra' },
    rate_limits: {
      five_hour: { used_percentage: 12, resets_at: inAnHour },
      seven_day: { used_percentage: 95, resets_at: inAnHour + 86_400 }
    }
  })
  await writeFile(join(home, 'status.json'), status)
  await page.keyboard.type(`${command} < status.json`)
  await page.keyboard.press('Enter')
  await expect(chip).toHaveAccessibleName(
    'Claude Code, Lyra, 5-hour session 12% used, Week 95% used. Show plan limits',
    { timeout: 15_000 }
  )
  await expect(chip.getByText('7d 95%')).toHaveAttribute('data-level', 'high')

  // Undo puts Claude Code's settings back as they were.
  await chip.click()
  await panel.getByRole('button', { name: 'Undo setup' }).click()
  await expect(panel.getByRole('button', { name: 'Set up' })).toBeVisible()
  expect(JSON.parse(await readFile(settingsFile, 'utf8'))).toEqual({})
  await app.close()
})

const ZSH = ['/bin/zsh', '/usr/bin/zsh'].find((path) => existsSync(path))

test('suggests from history and edits the command line with the mouse in zsh', async () => {
  test.skip(!ZSH, 'Needs zsh')
  await writeFile(
    join(home, '.zshrc'),
    "HISTFILE=~/.zsh_history\nHISTSIZE=100\nSAVEHIST=100\nPROMPT='$ '\n"
  )
  await writeFile(join(home, '.zsh_history'), 'printf suggested > suggested.txt\n')
  const app = await launch(ZSH)
  const page = await app.firstWindow()
  await expect(page.getByRole('tab', { name: /zsh/ })).toHaveAttribute('aria-selected', 'true')
  const input = page.locator('.xterm-helper-textarea').first()
  await input.focus()
  const run = async (command: string): Promise<void> => {
    await page.keyboard.type(command)
    await page.keyboard.press('Enter')
  }
  const fileText = (name: string) => () => readFile(join(home, name), 'utf8').catch(() => '')

  // The rest of a command from history shows in grey and → takes it.
  await page.keyboard.type('printf sug')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect.poll(fileText('suggested.txt')).toBe('suggested')

  // Find the cell size, then start from the top of a clear screen.
  await run('stty size > size.txt')
  await expect.poll(fileText('size.txt')).toMatch(/^\d+ \d+/)
  const [rows, cols] = (await fileText('size.txt')()).trim().split(' ').map(Number)
  const clear = async (mark: string): Promise<void> => {
    await run(`clear && printf ok > ${mark}`)
    await expect.poll(fileText(mark)).toBe('ok')
  }
  await clear('cleared-1')
  const screen = page.locator('.xterm-screen').first()
  const box = await screen.boundingBox()
  if (!box || !rows || !cols) throw new Error('No terminal on screen')
  const cell = { width: box.width / cols, height: box.height / rows }
  const at = (column: number) => ({
    x: box.x + column * cell.width,
    y: box.y + cell.height / 2
  })

  // A click puts the cursor between "b" and "c" ("$ printf " is 9 cells).
  await page.keyboard.type('printf abcdef > edit.txt')
  const between = at(11)
  await page.mouse.click(between.x + 1, between.y)
  await page.keyboard.type('X')
  await page.keyboard.press('Enter')
  await expect.poll(fileText('edit.txt')).toBe('abXcdef')
  await clear('cleared-2')

  // Backspace deletes the text selected with the mouse: "ell" of "hello".
  await page.keyboard.type('printf hello > selected.txt')
  const from = at(10)
  const to = at(13)
  await page.mouse.move(from.x + 1, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x - 1, to.y, { steps: 5 })
  await page.mouse.up()
  await input.focus()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Enter')
  await expect.poll(fileText('selected.txt')).toBe('ho')
  await clear('cleared-3')

  // Typing replaces the selection: "ell" becomes "ipp", as in "hippo".
  await page.keyboard.type('printf hello > typed.txt')
  await page.mouse.move(from.x + 1, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x - 1, to.y, { steps: 5 })
  await page.mouse.up()
  await input.focus()
  await page.keyboard.type('ipp')
  await page.keyboard.press('Enter')
  await expect.poll(fileText('typed.txt')).toBe('hippo')

  // Shift+Enter adds a line instead of running the command.
  await page.keyboard.type('printf one > lines.txt')
  await page.keyboard.press('Shift+Enter')
  await page.waitForTimeout(300)
  expect(await fileText('lines.txt')()).toBe('')
  await run('printf two >> lines.txt')
  await expect.poll(fileText('lines.txt')).toBe('onetwo')
  await app.close()
})

test('shows a pasted picture while the pointer rests on its [Image #N] tag', async () => {
  // Resting the pointer row by row takes a while on a slow runner.
  test.setTimeout(60_000)
  const app = await launch()
  const page = await app.firstWindow()
  await expect(page.getByRole('tab', { name: /sh/ })).toBeVisible({ timeout: 15_000 })

  // A small grey picture on the clipboard, as after a screenshot.
  await app.evaluate(async ({ clipboard, nativeImage, ClipboardItem }) => {
    const image = nativeImage.createFromBuffer(Buffer.alloc(40 * 20 * 4, 200), {
      width: 40,
      height: 20
    })
    await clipboard.write([
      new ClipboardItem({
        'image/png': new Blob([new Uint8Array(image.toPNG())], { type: 'image/png' })
      })
    ])
  })

  // Stands in for Claude Code, which prints the tag a moment after the paste.
  await page.locator('.xterm-helper-textarea').first().focus()
  await page.keyboard.type('clear')
  await page.keyboard.press('Enter')
  await page.keyboard.type("sleep 1; printf 'look [Image #%s]\\n' 1")
  await page.keyboard.press('Enter')
  await page.keyboard.press('Control+v')

  const preview = page.locator('img[alt="Pasted image 1"]')
  const screen = await page.locator('.xterm-screen').first().boundingBox()
  if (!screen) throw new Error('no terminal on screen')
  // The tag is near the top: on the second row, or lower when a narrow
  // terminal wraps the command. Rest the pointer along the top rows until the picture shows.
  const right = Math.min(screen.width, 600)
  const bottom = Math.min(screen.height, 200)
  await expect(async () => {
    // Steps smaller than a row's height and half the tag's width, so every
    // row is tried and the tag can't fall between two stops.
    for (let y = 2; y < bottom; y += 8) {
      for (let x = 2; x < right; x += 36) {
        await page.mouse.move(screen.x + x, screen.y + y)
        if (await preview.isVisible()) return
      }
    }
    throw new Error('no preview yet')
  }).toPass({ timeout: 40_000 })
  await expect(preview).toHaveAttribute('src', /^data:image\/png;base64,/)

  await page.mouse.move(screen.x + 400, screen.y + 400)
  await expect(preview).toBeHidden()
  await app.close()
})

test('drags the project list and the split line to new sizes and keeps them', async () => {
  const folder = join(home, 'code', 'nebula-web')
  await mkdir(folder, { recursive: true })
  await writeFile(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: [
        { id: 'p-nebula', name: 'nebula-web', path: folder, color: 'purple', groupId: null }
      ],
      groups: [],
      activeProjectId: 'p-nebula'
    })
  )
  let app = await launch()
  let page = await app.firstWindow()
  await expect(page.getByRole('tab', { name: /sh/ })).toBeVisible({ timeout: 15_000 })

  const list = () => page.getByRole('navigation', { name: 'Projects' })
  const listHandle = () => page.getByRole('separator', { name: 'Project list width' })
  await expect(listHandle()).toHaveAttribute('aria-valuenow', '300')
  const box = await listHandle().boundingBox()
  if (!box) throw new Error('No project list handle')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect(listHandle()).toHaveAttribute('aria-valuenow', '380')
  await expect.poll(async () => (await list().boundingBox())?.width).toBe(380)

  await page.getByRole('button', { name: 'Split' }).click()
  const split = () => page.getByRole('separator', { name: 'Server and terminal heights' })
  await expect(split()).toHaveAttribute('aria-valuenow', '50')
  await split().focus()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(split()).toHaveAttribute('aria-valuenow', '40')
  const saved = async (): Promise<unknown> =>
    (JSON.parse(await readFile(join(userData, 'settings.json'), 'utf8')) as { splitRatio?: number })
      .splitRatio
  await expect.poll(saved).toBe(0.4)
  await app.close()

  app = await launch()
  page = await app.firstWindow()
  await expect(listHandle()).toHaveAttribute('aria-valuenow', '380', { timeout: 15_000 })
  await page.getByRole('button', { name: 'Split' }).click()
  await expect(split()).toHaveAttribute('aria-valuenow', '40')
  await app.close()
})

test('shows the files of the folder a home-folder terminal goes into', async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  const folder = join(home, 'code', 'aurora-api')
  await mkdir(join(folder, 'src'), { recursive: true })
  await writeFile(join(folder, 'README.md'), '# aurora-api\n')
  await writeFile(join(folder, 'src', 'index.ts'), 'export const port = 4000\n')
  execFileSync('git', ['init', '-q'], { cwd: folder })

  const app = await launch()
  const page = await app.firstWindow()
  await expect(page.getByRole('tab', { name: /sh/ })).toHaveAttribute('aria-selected', 'true', {
    timeout: 15_000
  })
  const panel = page.getByRole('complementary', { name: 'Project files' })
  // In home itself, the panel says how to fill it.
  await expect(panel.getByText(/Go into a folder with cd/)).toBeVisible()

  await page.locator('.xterm-helper-textarea').first().focus()
  await page.keyboard.type('cd code/aurora-api/src')
  await page.keyboard.press('Enter')
  // The whole repository shows, from its top folder, with only the search above it.
  const tree = panel.getByRole('tree', { name: 'File tree' })
  await expect(tree.getByRole('treeitem', { name: /^README\.md/ })).toBeVisible()
  await expect(panel.getByText('aurora-api', { exact: true })).toHaveCount(0)
  await tree.getByRole('treeitem', { name: /^src/ }).click()
  await tree.getByRole('treeitem', { name: /^index\.ts/ }).click()
  await expect(page.getByRole('tab', { name: 'index.ts' })).toHaveAttribute('aria-selected', 'true')
  await expect(
    page.locator('.modified-in-monaco-diff-editor .view-lines:not(.line-delete)')
  ).toContainText('export const port = 4000')

  // Back home, the panel goes back to its note.
  await page.getByRole('tab', { name: /sh/ }).click()
  await page.locator('.xterm-helper-textarea:focus').waitFor()
  await page.keyboard.type('cd')
  await page.keyboard.press('Enter')
  await expect(panel.getByText(/Go into a folder with cd/)).toBeVisible()
  await app.close()
})

test('opens the folder a home-folder terminal is in as a project, terminal and all', async () => {
  test.skip(process.platform === 'win32', 'Uses a POSIX shell')
  const folder = join(home, 'code', 'aurora-api')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'README.md'), '# aurora-api\n')
  execFileSync('git', ['init', '-q'], { cwd: folder })

  const app = await launch()
  const page = await app.firstWindow()
  await expect(page.getByRole('tab', { name: /sh/ })).toHaveAttribute('aria-selected', 'true', {
    timeout: 15_000
  })
  // Not in a folder yet: nothing to open.
  await expect(page.getByRole('button', { name: /as a project/ })).toHaveCount(0)

  await page.locator('.xterm-helper-textarea').first().focus()
  await page.keyboard.type('cd code/aurora-api && export MARK=kept')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Add aurora-api as a project and open it' }).click()
  const form = page.getByRole('dialog', { name: 'New project' })
  await expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('aurora-api')
  await form.getByRole('button', { name: 'Add project' }).click()

  const sidebar = page.getByRole('navigation', { name: 'Projects' })
  await expect(sidebar.getByRole('button', { name: /^aurora-api/ })).toHaveAttribute(
    'aria-current',
    'page'
  )
  // The same shell came along: one tab, still where it was, with what it had set.
  await expect(page.getByRole('tab')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Split' })).toBeVisible()
  await page.locator('.xterm-helper-textarea').first().focus()
  await page.keyboard.type('printf "$MARK" > mark.txt')
  await page.keyboard.press('Enter')
  await expect.poll(() => readFile(join(folder, 'mark.txt'), 'utf8').catch(() => '')).toBe('kept')

  // The home folder kept no tab of its own.
  await sidebar.getByRole('button', { name: /^Home folder/ }).click()
  await expect(page.getByRole('tab')).toHaveCount(0)
  await app.close()
})

// Measures how fast Meu Terminal opens and how much memory it uses with ten
// projects open, each with its own terminal. The projects are made up and live
// in a temporary home folder.
//
//   npm run measure                                  # the built app (out/)
//   npm run measure -- --app "dist/mac-arm64/Meu Terminal.app/Contents/MacOS/Meu Terminal"
//
// Startup is the time from launching the app to a shell answering in its first
// tab. Memory is the sum of every Electron process (main, window, GPU…) after
// all ten projects have a working terminal; the shells themselves are counted
// apart, since they are the user's own programs.
/* eslint-disable no-console -- a command-line tool that reports in the terminal */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const root = join(import.meta.dirname, '..')
const runs = 3
const appIndex = process.argv.indexOf('--app')
const executablePath = appIndex === -1 ? undefined : resolve(process.argv[appIndex + 1] ?? '')

const NAMES = [
  'aurora-api',
  'nebula-web',
  'nebula-docs',
  'orbit-cli',
  'comet-mobile',
  'pulsar-bot',
  'quasar-ui',
  'zenith-db',
  'meteor-jobs',
  'lunar-site'
]
const COLORS = ['blue', 'purple', 'teal', 'orange', 'pink', 'green']

function seed(home, userData) {
  const projects = NAMES.map((name, index) => {
    const path = join(home, 'code', name)
    mkdirSync(path, { recursive: true })
    writeFileSync(join(path, 'README.md'), `# ${name}\n`)
    return {
      id: `p-${String(index)}`,
      name,
      path,
      color: COLORS[index % COLORS.length],
      groupId: null
    }
  })
  writeFileSync(
    join(userData, 'projects.json'),
    JSON.stringify({ version: 1, projects, groups: [], activeProjectId: 'p-0' })
  )
}

/** Types a command in the terminal on screen and waits for the shell to run it. */
async function shellAnswers(page, folder, marker) {
  // Only the project on screen shows its terminal; the others stay in the page.
  const screen = page.locator('.xterm-screen:visible').first()
  await screen.waitFor({ timeout: 30_000 })
  await screen.click()
  await page.keyboard.type(`echo $((1+1)) > ${marker}.txt\n`)
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (existsSync(join(folder, `${marker}.txt`))) return
    await new Promise((done) => setTimeout(done, 10))
  }
  throw new Error(`The shell didn't answer (${marker})`)
}

/** Every process below `pid`: its resident memory in MB and its command name. */
function descendants(pid) {
  const rows = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,rss=,comm='], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((line) => {
      const [child, ppid, rss, ...command] = line.trim().split(/\s+/)
      return {
        child: Number(child),
        ppid: Number(ppid),
        rss: Number(rss),
        command: command.join(' ')
      }
    })
  const found = new Map()
  const walk = (parent) => {
    for (const { child, ppid, rss, command } of rows) {
      if (ppid === parent && !found.has(child)) {
        found.set(child, { mb: rss / 1024, command })
        walk(child)
      }
    }
  }
  walk(pid)
  return found
}

async function measureOnce() {
  const home = mkdtempSync(join(tmpdir(), 'meu-terminal-measure-home-'))
  const userData = mkdtempSync(join(tmpdir(), 'meu-terminal-measure-data-'))
  seed(home, userData)
  const args = executablePath ? [] : [root]
  args.push(`--user-data-dir=${userData}`)
  if (process.platform === 'linux') args.push('--no-sandbox')
  const started = performance.now()
  const app = await electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args,
    env: { ...process.env, HOME: home, SHELL: '/bin/sh', LANG: 'en_US.UTF-8' }
  })
  try {
    const page = await app.firstWindow()
    await shellAnswers(page, join(home, 'code', NAMES[0]), 'ready')
    const startup = performance.now() - started

    for (const name of NAMES.slice(1)) {
      await page.locator('nav button', { hasText: name }).first().click()
      await shellAnswers(page, join(home, 'code', name), name)
    }
    await page.waitForTimeout(3000)

    const metrics = await app.evaluate(({ app: electronApp }) =>
      electronApp.getAppMetrics().map((metric) => ({
        pid: metric.pid,
        type: metric.type,
        mb: metric.memory.workingSetSize / 1024
      }))
    )
    const electronPids = new Set(metrics.map((metric) => metric.pid))
    let electronMb = metrics.reduce((sum, metric) => sum + metric.mb, 0)
    const mainPid = metrics.find((metric) => metric.type === 'Browser')?.pid
    let shellsMb = 0
    let shells = 0
    if (mainPid !== undefined) {
      for (const [pid, { mb, command }] of descendants(mainPid)) {
        if (electronPids.has(pid)) continue
        // The shells are ours to count apart; anything else is Chromium's.
        if (/(^|\/)-?(sh|bash|zsh|dash)$/.test(command)) {
          shellsMb += mb
          shells += 1
        } else {
          electronMb += mb
        }
      }
    }
    const byType = {}
    for (const metric of metrics) byType[metric.type] = (byType[metric.type] ?? 0) + metric.mb
    return { startup, electronMb, shellsMb, shells, byType }
  } finally {
    await app.close()
    rmSync(home, { recursive: true, force: true })
    rmSync(userData, { recursive: true, force: true })
  }
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

const results = []
for (let run = 1; run <= runs; run += 1) {
  const result = await measureOnce()
  results.push(result)
  console.log(
    `Run ${String(run)}: startup ${result.startup.toFixed(0)} ms, app ${result.electronMb.toFixed(0)} MB, ` +
      `${String(result.shells)} shells ${result.shellsMb.toFixed(0)} MB`
  )
}
const last = results.at(-1)
console.log('')
console.log(
  `Platform: ${process.platform} ${process.arch}, ${executablePath ? 'packaged app' : 'built app'}`
)
console.log(
  `Startup to a working shell (median of ${String(runs)}): ${median(results.map((r) => r.startup)).toFixed(0)} ms`
)
console.log(
  `Memory with 10 projects open (median): ${median(results.map((r) => r.electronMb)).toFixed(0)} MB`
)
console.log(
  `  by process type (last run): ${Object.entries(last.byType)
    .map(([type, mb]) => `${type} ${mb.toFixed(0)} MB`)
    .join(', ')}`
)
console.log(
  `  the shells themselves add about ${median(results.map((r) => r.shellsMb)).toFixed(0)} MB`
)

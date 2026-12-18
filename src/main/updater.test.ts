import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LATEST_RELEASE_URL, RELEASES_PAGE_URL, type UpdateState } from '@shared/update'
import {
  appBundleOf,
  applyStagedBundle,
  cleanUpAfterUpdate,
  replacedPath,
  scheduleUpdateChecks,
  stagedPath,
  Updater,
  type CheckResult,
  type UpdaterDeps
} from './updater'

const ZIP_BYTES = 'the zipped app'
const ZIP_HASH = createHash('sha256').update(ZIP_BYTES).digest('hex')
const download = (name: string) =>
  `https://github.com/samuel-cardoso/meu-terminal/releases/download/v0.3.0/${name}`

const latest = (tag = 'v0.3.0') => ({
  tag_name: tag,
  html_url: `${RELEASES_PAGE_URL}/tag/${tag}`,
  assets: [
    { name: 'Meu-Terminal-arm64.zip', browser_download_url: download('Meu-Terminal-arm64.zip') },
    { name: 'SHA256SUMS.txt', browser_download_url: download('SHA256SUMS.txt') }
  ]
})

const plist = (id: string, version: string) =>
  `<plist><dict><key>CFBundleIdentifier</key><string>${id}</string>` +
  `<key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`

/** Writes a tiny .app with an Info.plist and a marker file. */
async function writeApp(path: string, version: string, id = 'io.github.meuterminal') {
  await mkdir(join(path, 'Contents', 'MacOS'), { recursive: true })
  await writeFile(join(path, 'Contents', 'Info.plist'), plist(id, version))
  await writeFile(join(path, 'Contents', 'MacOS', 'Meu Terminal'), version)
}

const versionOf = (bundle: string) =>
  readFile(join(bundle, 'Contents', 'MacOS', 'Meu Terminal'), 'utf8')

describe('Updater', () => {
  let root: string
  let applications: string
  let bundle: string
  let states: UpdateState[]

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'meu-terminal-update-test-'))
    applications = join(root, 'Applications')
    bundle = join(applications, 'Meu Terminal.app')
    await writeApp(bundle, '0.2.0')
    states = []
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  function makeUpdater(overrides: Partial<UpdaterDeps> = {}) {
    let temp = 0
    const deps: UpdaterDeps = {
      currentVersion: '0.2.0',
      arch: 'arm64',
      bundle,
      fetchJson: vi.fn(() => Promise.resolve<unknown>(latest())),
      fetchText: vi.fn(() => Promise.resolve(`${ZIP_HASH}  Meu-Terminal-arm64.zip\n`)),
      download: vi.fn(async (_url: string, dest: string) => {
        await writeFile(dest, ZIP_BYTES)
        return ZIP_HASH
      }),
      // Stands in for ditto -x -k: the "zip" holds the new app.
      extract: vi.fn(async (_zip: string, dir: string) => {
        await writeApp(join(dir, 'Meu Terminal.app'), '0.3.0')
      }),
      copy: (source, dest) => cp(source, dest, { recursive: true, verbatimSymlinks: true }),
      makeTempDir: async () => {
        const dir = join(root, `tmp-${String(temp++)}`)
        await mkdir(dir)
        return dir
      },
      canWrite: () => Promise.resolve(true),
      send: (state) => {
        states.push(state)
      },
      ...overrides
    }
    return { updater: new Updater(deps), deps }
  }

  it('finds a newer release and offers to install it', async () => {
    const { updater, deps } = makeUpdater()
    await expect(updater.check()).resolves.toBe('found')
    expect(deps.fetchJson).toHaveBeenCalledWith(LATEST_RELEASE_URL)
    expect(updater.current).toEqual({
      kind: 'available',
      version: '0.3.0',
      pageUrl: `${RELEASES_PAGE_URL}/tag/v0.3.0`,
      blocked: null
    })
  })

  it('says there’s nothing new when the release isn’t newer', async () => {
    const { updater } = makeUpdater({ fetchJson: () => Promise.resolve(latest('v0.2.0')) })
    await expect(updater.check()).resolves.toBe('none')
    expect(updater.current).toEqual({ kind: 'none' })
  })

  it('reports a failed check without changing what it offers', async () => {
    const { updater } = makeUpdater({ fetchJson: () => Promise.reject(new Error('offline')) })
    await expect(updater.check()).resolves.toBe('failed')
    expect(updater.current).toEqual({ kind: 'none' })
  })

  it('offers only the release page when it can’t replace the app', async () => {
    const cases: [Partial<UpdaterDeps>, string][] = [
      [{ canWrite: () => Promise.resolve(false) }, 'location'],
      [{ bundle: '/Volumes/Meu Terminal 0.2.0/Meu Terminal.app' }, 'location'],
      [{ bundle: '/private/var/folders/x/AppTranslocation/1/d/Meu Terminal.app' }, 'location'],
      [{ bundle: null }, 'unsupported'],
      [
        // The checksums are up but there's no file for this processor.
        {
          fetchJson: () => Promise.resolve({ ...latest(), assets: latest().assets.slice(1) })
        },
        'unsupported'
      ]
    ]
    for (const [overrides, blocked] of cases) {
      const { updater } = makeUpdater(overrides)
      await updater.check()
      expect(updater.current).toMatchObject({ kind: 'available', blocked })
      await updater.download()
      expect(updater.current.kind).toBe('available')
    }
  })

  it('waits for a new release’s files instead of offering it', async () => {
    let release: unknown = { ...latest(), assets: [] }
    const { updater } = makeUpdater({ fetchJson: () => Promise.resolve(release) })
    await expect(updater.check()).resolves.toBe('preparing')
    expect(updater.current).toEqual({ kind: 'none' })
    expect(updater.preparing).toBe('0.3.0')
    await updater.download()
    expect(updater.current).toEqual({ kind: 'none' })

    // The zips are up, the checksums not yet: still waiting.
    release = { ...latest(), assets: latest().assets.slice(0, 1) }
    await expect(updater.check()).resolves.toBe('preparing')

    release = latest()
    await expect(updater.check()).resolves.toBe('found')
    expect(updater.preparing).toBeNull()
    expect(updater.current).toMatchObject({ kind: 'available', version: '0.3.0', blocked: null })
  })

  it('downloads, checks and stages the new version beside the app', async () => {
    const { updater } = makeUpdater()
    await updater.check()
    await updater.download()

    expect(states.map((state) => state.kind)).toEqual(['available', 'downloading', 'ready'])
    expect(updater.isReady).toBe(true)
    expect(await versionOf(stagedPath(bundle))).toBe('0.3.0')
    expect(await versionOf(bundle)).toBe('0.2.0')
    // The download folder is gone.
    expect((await readdir(root)).filter((name) => name.startsWith('tmp-'))).toEqual([])
  })

  it('keeps a later check from undoing a download', async () => {
    const { updater } = makeUpdater()
    await updater.check()
    await updater.download()
    await expect(updater.check()).resolves.toBe('found')
    expect(updater.current).toEqual({ kind: 'ready', version: '0.3.0' })
  })

  it('refuses a download whose hash doesn’t match the release', async () => {
    const { updater, deps } = makeUpdater({
      fetchText: () => Promise.resolve(`${'0'.repeat(64)}  Meu-Terminal-arm64.zip\n`)
    })
    await updater.check()
    await updater.download()
    expect(updater.current).toMatchObject({ kind: 'failed', reason: 'checksum' })
    expect(deps.extract).not.toHaveBeenCalled()
    await expect(readdir(stagedPath(bundle))).rejects.toThrow()
  })

  it('refuses an app that isn’t Meu Terminal or isn’t the version announced', async () => {
    for (const [id, version] of [
      ['com.example.other', '0.3.0'],
      ['io.github.meuterminal', '0.2.9']
    ] as const) {
      const { updater } = makeUpdater({
        extract: async (_zip, dir) => {
          await writeApp(join(dir, 'Meu Terminal.app'), version, id)
        }
      })
      await updater.check()
      await updater.download()
      expect(updater.current).toMatchObject({ kind: 'failed', reason: 'bundle' })
    }
    await expect(readdir(stagedPath(bundle))).rejects.toThrow()
  })

  it('reports a broken download and lets it try again', async () => {
    let attempts = 0
    const { updater } = makeUpdater({
      download: async (_url, dest) => {
        if (attempts++ === 0) throw new Error('connection reset')
        await writeFile(dest, ZIP_BYTES)
        return ZIP_HASH
      }
    })
    await updater.check()
    await updater.download()
    expect(updater.current).toMatchObject({
      kind: 'failed',
      reason: 'network',
      pageUrl: `${RELEASES_PAGE_URL}/tag/v0.3.0`
    })
    await updater.download()
    expect(updater.current).toEqual({ kind: 'ready', version: '0.3.0' })
  })
})

describe('scheduleUpdateChecks', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const schedule = { firstMs: 15_000, everyMs: 6 * 3_600_000, preparingMs: 600_000 }

  it('looks after the app settles, then every few hours', async () => {
    const check = vi.fn(() => Promise.resolve<CheckResult>('none'))
    const checks = scheduleUpdateChecks(check, schedule)
    await vi.advanceTimersByTimeAsync(14_999)
    expect(check).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(check).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(schedule.everyMs)
    expect(check).toHaveBeenCalledTimes(2)
    checks.stop()
    await vi.advanceTimersByTimeAsync(schedule.everyMs)
    expect(check).toHaveBeenCalledTimes(2)
  })

  it('looks again soon while a release waits for its files', async () => {
    const results: CheckResult[] = ['preparing', 'preparing', 'found']
    const check = vi.fn(() => Promise.resolve(results.shift() ?? 'none'))
    const checks = scheduleUpdateChecks(check, schedule)
    await vi.advanceTimersByTimeAsync(schedule.firstMs)
    await vi.advanceTimersByTimeAsync(schedule.preparingMs)
    expect(check).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(schedule.preparingMs)
    expect(check).toHaveBeenCalledTimes(3)
    // Found: no more quick looks.
    await vi.advanceTimersByTimeAsync(schedule.preparingMs * 3)
    expect(check).toHaveBeenCalledTimes(3)
    checks.stop()
  })

  it('keeps a look from the menu to the same schedule', async () => {
    const check = vi.fn(() => Promise.resolve<CheckResult>('preparing'))
    const checks = scheduleUpdateChecks(check, schedule)
    await expect(checks.checkNow()).resolves.toBe('preparing')
    await vi.advanceTimersByTimeAsync(schedule.preparingMs)
    // The menu's look, then the first scheduled one, which also takes the quick look's place.
    expect(check).toHaveBeenCalledTimes(2)
    checks.stop()
    await vi.advanceTimersByTimeAsync(schedule.everyMs)
    expect(check).toHaveBeenCalledTimes(2)
  })
})

describe('putting the new version in place', () => {
  let applications: string
  let bundle: string

  beforeEach(async () => {
    applications = await mkdtemp(join(tmpdir(), 'meu-terminal-apply-'))
    bundle = join(applications, 'Meu Terminal.app')
    await writeApp(bundle, '0.2.0')
  })

  afterEach(async () => {
    await rm(applications, { recursive: true, force: true })
  })

  it('swaps the staged app in and keeps the old one aside until the next start', async () => {
    await writeApp(stagedPath(bundle), '0.3.0')
    expect(applyStagedBundle(bundle)).toBe(true)
    expect(await versionOf(bundle)).toBe('0.3.0')
    expect(await versionOf(replacedPath(bundle))).toBe('0.2.0')

    await cleanUpAfterUpdate(bundle)
    expect(await readdir(applications)).toEqual(['Meu Terminal.app'])
  })

  it('does nothing when no version is staged', async () => {
    expect(applyStagedBundle(bundle)).toBe(false)
    expect(await versionOf(bundle)).toBe('0.2.0')
  })

  it('finds the bundle of a packaged Mac app', () => {
    expect(
      appBundleOf('/Applications/Meu Terminal.app/Contents/MacOS/Meu Terminal', 'darwin')
    ).toBe('/Applications/Meu Terminal.app')
    expect(appBundleOf('/usr/lib/electron/electron', 'darwin')).toBeNull()
    expect(appBundleOf('/Applications/Meu Terminal.app/Contents/MacOS/x', 'linux')).toBeNull()
  })
})

import { existsSync, renameSync, rmSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import {
  checksumFor,
  isNewerVersion,
  LATEST_RELEASE_URL,
  NO_UPDATE,
  parseRelease,
  readInfoPlist,
  updateZipName,
  type ReleaseInfo,
  type UpdateFailure,
  type UpdateState
} from '@shared/update'

/** The app's own bundle id, which a downloaded app must carry. */
export const APP_BUNDLE_ID = 'io.github.meuterminal'

/** Where the next version waits, beside the installed app, until the app quits. */
export const stagedPath = (bundle: string): string =>
  join(dirname(bundle), `.${basename(bundle)}.update`)

/** Where the replaced version goes until the next start removes it. */
export const replacedPath = (bundle: string): string =>
  join(dirname(bundle), `.${basename(bundle)}.old`)

/**
 * The .app bundle the running app lives in, or null when it isn't a packaged
 * Mac app (run from source, or on another system).
 */
export function appBundleOf(execPath: string, platform: NodeJS.Platform): string | null {
  if (platform !== 'darwin') return null
  // …/Meu Terminal.app/Contents/MacOS/Meu Terminal
  const bundle = dirname(dirname(dirname(execPath)))
  return bundle.endsWith('.app') ? bundle : null
}

/**
 * Puts the waiting version in place of the installed one. Runs as the app
 * quits, so nothing loads from the bundle after the swap. Returns false and
 * leaves the installed app as it was when it can't.
 */
export function applyStagedBundle(bundle: string): boolean {
  const staged = stagedPath(bundle)
  const replaced = replacedPath(bundle)
  if (!existsSync(staged)) return false
  try {
    rmSync(replaced, { recursive: true, force: true })
    renameSync(bundle, replaced)
  } catch {
    return false
  }
  try {
    renameSync(staged, bundle)
    return true
  } catch {
    // Put the installed version back.
    renameSync(replaced, bundle)
    return false
  }
}

/** Removes what an update left beside the app: the old version, or a half-done download. */
export async function cleanUpAfterUpdate(bundle: string): Promise<void> {
  await Promise.all([
    rm(replacedPath(bundle), { recursive: true, force: true }),
    rm(stagedPath(bundle), { recursive: true, force: true })
  ]).catch(() => undefined)
}

export interface UpdaterDeps {
  currentVersion: string
  arch: string
  /** The installed .app, or null when the app can't replace itself. */
  bundle: string | null
  /** GitHub's answer about the latest release. */
  fetchJson: (url: string) => Promise<unknown>
  fetchText: (url: string) => Promise<string>
  /** Saves the file at `url` to `dest` and resolves to its SHA-256, in hex. */
  download: (url: string, dest: string) => Promise<string>
  /** Unzips an app, keeping its links and permissions (`ditto -x -k` on a Mac). */
  extract: (zip: string, dir: string) => Promise<void>
  /** Copies an app bundle as it is (`ditto` on a Mac). */
  copy: (source: string, dest: string) => Promise<void>
  /** A new, empty folder for the download. */
  makeTempDir: () => Promise<string>
  canWrite: (dir: string) => Promise<boolean>
  send: (state: UpdateState) => void
  log?: (message: string, error: unknown) => void
}

/**
 * What a check found. `preparing` is a newer release whose files aren't
 * there yet: GitHub publishes the release minutes before the Mac build
 * attaches them, and SHA256SUMS.txt goes up last.
 */
export type CheckResult = 'none' | 'found' | 'preparing' | 'failed'

export interface UpdateSchedule {
  /** The first look waits for the app to settle. */
  firstMs: number
  /** Then one look every few hours. */
  everyMs: number
  /** A release still waiting for its files is looked at again sooner. */
  preparingMs: number
}

/** The scheduled looks, and a way to look now that keeps to the same schedule. */
export interface UpdateChecks {
  /** Looks now, from the menu, and looks again soon when the files aren't up yet. */
  checkNow: () => Promise<CheckResult>
  stop: () => void
}

/**
 * Looks for new versions on a schedule, and again soon after finding one
 * whose files are still on their way.
 */
export function scheduleUpdateChecks(
  check: () => Promise<CheckResult>,
  { firstMs, everyMs, preparingMs }: UpdateSchedule
): UpdateChecks {
  let soon: ReturnType<typeof setTimeout> | undefined
  const checkNow = async (): Promise<CheckResult> => {
    clearTimeout(soon)
    const result = await check()
    if (result === 'preparing') {
      soon = setTimeout(() => void checkNow(), preparingMs)
    }
    return result
  }
  const first = setTimeout(() => void checkNow(), firstMs)
  const every = setInterval(() => void checkNow(), everyMs)
  return {
    checkNow,
    stop: () => {
      clearTimeout(first)
      clearTimeout(soon)
      clearInterval(every)
    }
  }
}

/** Finds, downloads and stages new versions. The swap itself happens on quit. */
export class Updater {
  private state: UpdateState = NO_UPDATE
  private release: ReleaseInfo | null = null
  private checking: Promise<CheckResult> | null = null
  private waitingFor: string | null = null

  constructor(private readonly deps: UpdaterDeps) {}

  get current(): UpdateState {
    return this.state
  }

  /** The newer version the last check found without its files yet, if any. */
  get preparing(): string | null {
    return this.waitingFor
  }

  /** True once a checked version waits to go in place. */
  get isReady(): boolean {
    return this.state.kind === 'ready'
  }

  /** Asks GitHub for the latest release. A download under way or done is left alone. */
  check(): Promise<CheckResult> {
    this.checking ??= this.runCheck().finally(() => {
      this.checking = null
    })
    return this.checking
  }

  private async runCheck(): Promise<CheckResult> {
    let release: ReleaseInfo | null
    try {
      release = parseRelease(await this.deps.fetchJson(LATEST_RELEASE_URL), this.deps.arch)
    } catch (error) {
      this.deps.log?.('Checking for updates failed', error)
      return 'failed'
    }
    if (this.state.kind === 'downloading' || this.state.kind === 'ready') return 'found'
    this.waitingFor = null
    if (!release || !isNewerVersion(release.version, this.deps.currentVersion)) {
      this.release = null
      this.set(NO_UPDATE)
      return 'none'
    }
    const { bundle } = this.deps
    if (bundle && !release.checksumsUrl) {
      // Offering it now would only send people to a page with nothing to download.
      this.release = null
      this.waitingFor = release.version
      this.set(NO_UPDATE)
      return 'preparing'
    }
    this.release = release
    const blocked =
      !bundle || !release.zipUrl || !release.checksumsUrl
        ? 'unsupported'
        : (await this.isMovable(bundle))
          ? null
          : 'location'
    this.set({ kind: 'available', version: release.version, pageUrl: release.pageUrl, blocked })
    return 'found'
  }

  /** The app can be replaced when it isn't translocated or on a disk image, and its folder is writable. */
  private async isMovable(bundle: string): Promise<boolean> {
    if (bundle.includes('/AppTranslocation/') || bundle.startsWith('/Volumes/')) return false
    return this.deps.canWrite(dirname(bundle))
  }

  /** Downloads the available version, checks it and stages it beside the app. */
  async download(): Promise<void> {
    const release = this.release
    const { bundle } = this.deps
    if (this.state.kind !== 'available' && this.state.kind !== 'failed') return
    if (this.state.kind === 'available' && this.state.blocked !== null) return
    if (!release?.zipUrl || !release.checksumsUrl || !bundle) return
    const { version, pageUrl, zipUrl, checksumsUrl } = release
    this.set({ kind: 'downloading', version })

    const fail = (reason: UpdateFailure, error: unknown): void => {
      this.deps.log?.(`Updating to ${version} failed (${reason})`, error)
      this.set({ kind: 'failed', version, pageUrl, reason })
    }

    let dir: string
    try {
      dir = await this.deps.makeTempDir()
    } catch (error) {
      fail('install', error)
      return
    }
    try {
      const zip = join(dir, updateZipName(this.deps.arch))
      let expected: string | null
      let actual: string
      try {
        expected = checksumFor(
          await this.deps.fetchText(checksumsUrl),
          updateZipName(this.deps.arch)
        )
        actual = await this.deps.download(zipUrl, zip)
      } catch (error) {
        fail('network', error)
        return
      }
      if (expected === null || expected !== actual.toLowerCase()) {
        fail('checksum', new Error(`expected ${String(expected)}, got ${actual}`))
        return
      }

      const unzipped = join(dir, 'app')
      const app = join(unzipped, basename(bundle))
      try {
        await this.deps.extract(zip, unzipped)
        const info = readInfoPlist(await readFile(join(app, 'Contents', 'Info.plist'), 'utf8'))
        if (info.id !== APP_BUNDLE_ID || info.version !== version) {
          throw new Error(`unexpected app: ${String(info.id)} ${String(info.version)}`)
        }
      } catch (error) {
        fail('bundle', error)
        return
      }

      try {
        const staged = stagedPath(bundle)
        await rm(staged, { recursive: true, force: true })
        await this.deps.copy(app, staged)
      } catch (error) {
        await rm(stagedPath(bundle), { recursive: true, force: true }).catch(() => undefined)
        fail('install', error)
        return
      }
      this.set({ kind: 'ready', version })
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined)
    }
  }

  private set(state: UpdateState): void {
    this.state = state
    this.deps.send(state)
  }
}

/**
 * Updates come from the project's GitHub releases. The app reads the latest
 * release, and when it's newer it offers to download it, check it against
 * the release's SHA256SUMS.txt and put it in place of the installed app.
 */

/** The latest published release, as GitHub's API describes it. */
export const LATEST_RELEASE_URL =
  'https://api.github.com/repos/samuel-cardoso/meu-terminal/releases/latest'

/** Every file the app downloads must come from the project's own releases. */
export const RELEASE_DOWNLOAD_PREFIX =
  'https://github.com/samuel-cardoso/meu-terminal/releases/download/'

/** The page of the project's releases, where an update can be downloaded by hand. */
export const RELEASES_PAGE_URL = 'https://github.com/samuel-cardoso/meu-terminal/releases'

/** The file that lists each release file's SHA-256. */
export const CHECKSUMS_FILE = 'SHA256SUMS.txt'

/** The zipped app the updater downloads for one processor. */
export const updateZipName = (arch: string): string => `Meu-Terminal-${arch}.zip`

/** Why the app can't put an update in place by itself. */
export type UpdateBlock =
  /** The app runs from a folder it can't write to (for example, the disk image). */
  | 'location'
  /** The release has no file for this computer, or it isn't a Mac. */
  | 'unsupported'

/** What went wrong while updating. */
export type UpdateFailure = 'network' | 'checksum' | 'bundle' | 'install'

export type UpdateState =
  | { kind: 'none' }
  | {
      kind: 'available'
      version: string
      /** The release's page, for downloading by hand. */
      pageUrl: string
      /** Null when the app can put the update in place itself. */
      blocked: UpdateBlock | null
    }
  | { kind: 'downloading'; version: string }
  /** Downloaded and checked: it goes in place when the app quits. */
  | { kind: 'ready'; version: string }
  | { kind: 'failed'; version: string; pageUrl: string; reason: UpdateFailure }

export const NO_UPDATE: UpdateState = { kind: 'none' }

type Version = readonly [number, number, number]

/** Reads "1.2.3" or "v1.2.3". Pre-releases and anything else give null. */
export function parseVersion(text: string): Version | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(text.trim())
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/** True when `candidate` is a newer version than `current`. */
export function isNewerVersion(candidate: string, current: string): boolean {
  const next = parseVersion(candidate)
  const now = parseVersion(current)
  if (!next || !now) return false
  for (let index = 0; index < 3; index++) {
    const a = next[index] ?? 0
    const b = now[index] ?? 0
    if (a !== b) return a > b
  }
  return false
}

export interface ReleaseInfo {
  /** The version without its leading v. */
  version: string
  pageUrl: string
  /** The zipped app for this computer, or null when the release has none. */
  zipUrl: string | null
  checksumsUrl: string | null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isReleaseFile = (url: unknown): url is string =>
  typeof url === 'string' && url.startsWith(RELEASE_DOWNLOAD_PREFIX) && !url.includes('..')

/**
 * Reads GitHub's answer about the latest release. Drafts, pre-releases and
 * files from anywhere but the project's own releases are left out.
 */
export function parseRelease(input: unknown, arch: string): ReleaseInfo | null {
  if (!isRecord(input) || input.draft === true || input.prerelease === true) return null
  const tag = input.tag_name
  if (typeof tag !== 'string') return null
  const parsed = parseVersion(tag)
  if (!parsed) return null
  const version = parsed.join('.')
  const pageUrl =
    typeof input.html_url === 'string' && input.html_url.startsWith(`${RELEASES_PAGE_URL}/`)
      ? input.html_url
      : RELEASES_PAGE_URL
  const assets = Array.isArray(input.assets) ? input.assets.filter(isRecord) : []
  const fileUrl = (name: string): string | null => {
    const url = assets.find((asset) => asset.name === name)?.browser_download_url
    return isReleaseFile(url) ? url : null
  }
  return {
    version,
    pageUrl,
    zipUrl: fileUrl(updateZipName(arch)),
    checksumsUrl: fileUrl(CHECKSUMS_FILE)
  }
}

/** The SHA-256 that a `shasum -a 256` listing gives for one file, or null. */
export function checksumFor(listing: string, fileName: string): string | null {
  for (const line of listing.split('\n')) {
    const match = /^([0-9a-f]{64}) [ *](.+)$/i.exec(line.trim())
    if (match?.[2]?.trim() === fileName) return match[1]?.toLowerCase() ?? null
  }
  return null
}

/** The bundle id and version an app's Info.plist declares. */
export function readInfoPlist(xml: string): { id: string | null; version: string | null } {
  const value = (key: string): string | null => {
    const match = new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(xml)
    return match?.[1]?.trim() ?? null
  }
  return { id: value('CFBundleIdentifier'), version: value('CFBundleShortVersionString') }
}

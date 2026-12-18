import { describe, expect, it } from 'vitest'
import {
  checksumFor,
  isNewerVersion,
  parseRelease,
  parseVersion,
  readInfoPlist,
  RELEASES_PAGE_URL
} from './update'

const download = (name: string) =>
  `https://github.com/samuel-cardoso/meu-terminal/releases/download/v0.3.0/${name}`

const release = (overrides: Record<string, unknown> = {}) => ({
  tag_name: 'v0.3.0',
  html_url: `${RELEASES_PAGE_URL}/tag/v0.3.0`,
  draft: false,
  prerelease: false,
  assets: [
    { name: 'Meu-Terminal-arm64.dmg', browser_download_url: download('Meu-Terminal-arm64.dmg') },
    { name: 'Meu-Terminal-arm64.zip', browser_download_url: download('Meu-Terminal-arm64.zip') },
    { name: 'Meu-Terminal-x64.zip', browser_download_url: download('Meu-Terminal-x64.zip') },
    { name: 'SHA256SUMS.txt', browser_download_url: download('SHA256SUMS.txt') }
  ],
  ...overrides
})

describe('versions', () => {
  it('reads plain versions, with or without a v', () => {
    expect(parseVersion('v1.2.3')).toEqual([1, 2, 3])
    expect(parseVersion('0.10.0')).toEqual([0, 10, 0])
    expect(parseVersion('1.2.3-beta.1')).toBeNull()
    expect(parseVersion('latest')).toBeNull()
  })

  it('compares each part as a number', () => {
    expect(isNewerVersion('0.10.0', '0.9.9')).toBe(true)
    expect(isNewerVersion('v0.2.0', '0.1.0')).toBe(true)
    expect(isNewerVersion('1.0.0', '0.99.99')).toBe(true)
    expect(isNewerVersion('0.1.0', '0.1.0')).toBe(false)
    expect(isNewerVersion('0.1.0', '0.2.0')).toBe(false)
    expect(isNewerVersion('nonsense', '0.1.0')).toBe(false)
  })
})

describe('parseRelease', () => {
  it('picks the zip for this processor and the checksums', () => {
    expect(parseRelease(release(), 'arm64')).toEqual({
      version: '0.3.0',
      pageUrl: `${RELEASES_PAGE_URL}/tag/v0.3.0`,
      zipUrl: download('Meu-Terminal-arm64.zip'),
      checksumsUrl: download('SHA256SUMS.txt')
    })
    expect(parseRelease(release(), 'x64')?.zipUrl).toBe(download('Meu-Terminal-x64.zip'))
  })

  it('leaves the zip out when the release has none for this processor', () => {
    expect(parseRelease(release({ assets: [] }), 'arm64')).toMatchObject({
      zipUrl: null,
      checksumsUrl: null
    })
  })

  it('takes files only from the project’s own releases', () => {
    const elsewhere = release({
      assets: [
        { name: 'Meu-Terminal-arm64.zip', browser_download_url: 'https://example.com/app.zip' },
        {
          name: 'SHA256SUMS.txt',
          browser_download_url: download('../../../other/repo/SHA256SUMS.txt')
        }
      ],
      html_url: 'https://example.com/release'
    })
    expect(parseRelease(elsewhere, 'arm64')).toMatchObject({
      zipUrl: null,
      checksumsUrl: null,
      pageUrl: RELEASES_PAGE_URL
    })
  })

  it('skips drafts, pre-releases and odd answers', () => {
    expect(parseRelease(release({ draft: true }), 'arm64')).toBeNull()
    expect(parseRelease(release({ prerelease: true }), 'arm64')).toBeNull()
    expect(parseRelease(release({ tag_name: 'v0.3.0-rc.1' }), 'arm64')).toBeNull()
    expect(parseRelease({ message: 'Not Found' }, 'arm64')).toBeNull()
    expect(parseRelease(null, 'arm64')).toBeNull()
  })
})

describe('checksumFor', () => {
  const a = 'a'.repeat(64)
  const b = 'B'.repeat(64)
  const listing = `${a}  Meu-Terminal-arm64.zip\n${b} *Meu-Terminal-x64.zip\n`

  it('finds a file’s hash in a shasum listing', () => {
    expect(checksumFor(listing, 'Meu-Terminal-arm64.zip')).toBe(a)
    expect(checksumFor(listing, 'Meu-Terminal-x64.zip')).toBe('b'.repeat(64))
  })

  it('gives null for a file the listing doesn’t name', () => {
    expect(checksumFor(listing, 'Meu-Terminal-arm64.dmg')).toBeNull()
    expect(checksumFor('not a listing', 'Meu-Terminal-arm64.zip')).toBeNull()
  })
})

describe('readInfoPlist', () => {
  it('reads the bundle id and version', () => {
    const xml = `<?xml version="1.0"?><plist><dict>
      <key>CFBundleIdentifier</key>
      <string>io.github.meuterminal</string>
      <key>CFBundleShortVersionString</key>
      <string>0.3.0</string>
    </dict></plist>`
    expect(readInfoPlist(xml)).toEqual({ id: 'io.github.meuterminal', version: '0.3.0' })
    expect(readInfoPlist('<plist/>')).toEqual({ id: null, version: null })
  })
})

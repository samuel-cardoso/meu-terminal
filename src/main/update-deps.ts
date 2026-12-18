import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { access, constants, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import { promisify } from 'node:util'
import { net } from 'electron'
import type { UpdaterDeps } from './updater'

const run = promisify(execFile)

/** A release's zipped app is about 120 MB; anything far bigger isn't ours. */
export const MAX_DOWNLOAD_BYTES = 600 * 1024 * 1024

async function get(url: string, version: string): Promise<Response> {
  const response = await net.fetch(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Meu-Terminal/${version}` }
  })
  if (!response.ok) throw new Error(`${url} answered ${String(response.status)}`)
  return response
}

/** Counts bytes and hashes them on their way to the file. */
function hashing(hash: ReturnType<typeof createHash>): Transform {
  let size = 0
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length
      if (size > MAX_DOWNLOAD_BYTES) {
        done(new Error('The download is larger than any release'))
        return
      }
      hash.update(chunk)
      done(null, chunk)
    }
  })
}

/** The updater's ties to the network, the disk and macOS's own tools. */
export function electronUpdaterDeps(
  version: string
): Omit<UpdaterDeps, 'currentVersion' | 'arch' | 'bundle' | 'send' | 'log'> {
  return {
    fetchJson: async (url) => (await get(url, version)).json(),
    fetchText: async (url) => (await get(url, version)).text(),
    download: async (url, dest) => {
      const response = await get(url, version)
      if (!response.body) throw new Error('The download came back empty')
      const hash = createHash('sha256')
      await pipeline(
        Readable.fromWeb(response.body as WebReadableStream<Uint8Array>),
        hashing(hash),
        createWriteStream(dest)
      )
      return hash.digest('hex')
    },
    extract: async (zip, dir) => {
      await run('/usr/bin/ditto', ['-x', '-k', zip, dir])
    },
    copy: async (source, dest) => {
      await run('/usr/bin/ditto', [source, dest])
    },
    makeTempDir: () => mkdtemp(join(tmpdir(), 'meu-terminal-update-')),
    canWrite: async (dir) => {
      try {
        await access(dir, constants.W_OK)
        return true
      } catch {
        return false
      }
    }
  }
}

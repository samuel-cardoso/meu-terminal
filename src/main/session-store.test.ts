import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Session } from '@shared/session'
import { SessionStore } from './session-store'

const session: Session = {
  version: 1,
  activeProjectId: null,
  panels: { sidebar: true, files: true },
  projects: [
    {
      id: null,
      tabs: [{ kind: 'terminal', cwd: null }],
      active: 0,
      view: 'terminal',
      files: { mode: 'all', expanded: [], selected: null }
    }
  ]
}

describe('SessionStore', () => {
  let dir: string
  let file: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'meu-terminal-session-'))
    file = join(dir, 'session.json')
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('starts empty', async () => {
    expect(await new SessionStore(file).load()).toEqual({ savedAt: null, session: null })
  })

  it('treats a broken file as nothing saved', async () => {
    await writeFile(file, '{ not json')
    expect((await new SessionStore(file).load()).session).toBeNull()
  })

  it('saves a session with the time', async () => {
    const store = new SessionStore(file, () => 1_700_000_000_000)
    await store.load()
    expect(await store.save(session)).toEqual({ savedAt: 1_700_000_000_000, session })
    const again = new SessionStore(file)
    expect(await again.load()).toEqual({ savedAt: 1_700_000_000_000, session })
    expect(JSON.parse(await readFile(file, 'utf8'))).not.toHaveProperty('restore')
  })

  it('opens a file saved with "Open like this" off, now that the app always opens with it', async () => {
    await writeFile(file, JSON.stringify({ restore: false, savedAt: 1_700_000_000_000, session }))
    expect(await new SessionStore(file).load()).toEqual({ savedAt: 1_700_000_000_000, session })
  })

  it('refuses something that is not a session', async () => {
    const store = new SessionStore(file)
    await store.load()
    await expect(store.save({ version: 9 })).rejects.toThrow('Invalid session')
    expect(store.current.session).toBeNull()
  })
})

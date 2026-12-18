import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileContent, FileWriteResult } from '@shared/files'
import { FileSession, flushAll, track, type FileSessionApi } from './file-session'

/** A pretend disk with one file. */
function fakeDisk(content: string | null = 'hello\n') {
  const disk = { content, mtimeMs: 1, writes: [] as string[] }
  const api: FileSessionApi = {
    read: vi.fn((): Promise<FileContent> => {
      if (disk.content === null) return Promise.resolve({ kind: 'missing' })
      return Promise.resolve({ kind: 'text', content: disk.content, mtimeMs: disk.mtimeMs })
    }),
    write: vi.fn((_p: string, _f: string, text: string, base: number): Promise<FileWriteResult> => {
      if (disk.content === null) return Promise.resolve({ ok: false, reason: 'missing' })
      if (base !== disk.mtimeMs) return Promise.resolve({ ok: false, reason: 'changed' })
      disk.content = text
      disk.mtimeMs += 1
      disk.writes.push(text)
      return Promise.resolve({ ok: true, mtimeMs: disk.mtimeMs })
    })
  }
  /** Another program writes the file. */
  const external = (text: string | null): void => {
    disk.content = text
    disk.mtimeMs += 10
  }
  return { disk, api, external }
}

let clock = 0
const now = () => clock

const open = async (api: FileSessionApi) => {
  const session = new FileSession({ api, projectId: 'p1', path: 'src/a.ts', now })
  await session.load()
  return session
}

beforeEach(() => {
  vi.useFakeTimers()
  clock = 0
})

afterEach(() => {
  vi.useRealTimers()
})

describe('FileSession', () => {
  it('loads the text and counts a revision', async () => {
    const { api } = fakeDisk()
    const session = await open(api)
    expect(session.text).toBe('hello\n')
    expect(session.state).toMatchObject({ status: 'ready', save: 'saved', revision: 1 })
  })

  it('reports files it cannot edit', async () => {
    const api = fakeDisk().api
    vi.mocked(api).read.mockResolvedValueOnce({ kind: 'tooLarge', size: 9_000_000 })
    expect((await open(api)).state).toMatchObject({ status: 'tooLarge', size: 9_000_000 })
    vi.mocked(api).read.mockResolvedValueOnce({ kind: 'binary' })
    expect((await open(api)).state.status).toBe('binary')
    expect((await open(fakeDisk(null).api)).state.status).toBe('missing')
  })

  it('saves shortly after typing stops, once', async () => {
    const { api, disk } = fakeDisk()
    const session = await open(api)
    session.edit('hello\nw')
    session.edit('hello\nworld')
    expect(session.state.save).toBe('pending')
    await vi.advanceTimersByTimeAsync(499)
    expect(disk.writes).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(disk.writes).toEqual(['hello\nworld'])
    expect(session.state.save).toBe('saved')
  })

  it('needs no save when the text goes back to what the disk has', async () => {
    const { api, disk } = fakeDisk()
    const session = await open(api)
    session.edit('hello!\n')
    session.edit('hello\n')
    expect(session.state.save).toBe('saved')
    await vi.advanceTimersByTimeAsync(1000)
    expect(disk.writes).toEqual([])
  })

  it('saves at once when flushed, for example before the window closes', async () => {
    const { api, disk } = fakeDisk()
    const session = await open(api)
    const stop = track(session)
    session.edit('bye\n')
    await flushAll()
    stop()
    expect(disk.writes).toEqual(['bye\n'])
  })

  it('takes changes made on disk when nobody is typing', async () => {
    const { api, external } = fakeDisk()
    const session = await open(api)
    external('from git\n')
    clock = 10_000
    await session.diskChanged()
    expect(session.text).toBe('from git\n')
    expect(session.state).toMatchObject({ revision: 2, conflict: false })
  })

  it('ignores its own save coming back from the watcher', async () => {
    const { api } = fakeDisk()
    const session = await open(api)
    session.edit('mine\n')
    await vi.advanceTimersByTimeAsync(500)
    await session.diskChanged()
    expect(session.state).toMatchObject({ revision: 1, conflict: false, save: 'saved' })
  })

  it('asks before replacing text that is being typed', async () => {
    const { api, disk, external } = fakeDisk()
    const session = await open(api)
    clock = 100
    session.edit('mine\n')
    external('theirs\n')
    await session.diskChanged()
    expect(session.state.conflict).toBe(true)
    expect(session.diskText).toBe('theirs\n')
    await vi.advanceTimersByTimeAsync(5000)
    expect(disk.content).toBe('theirs\n')
    await session.flush()
    expect(disk.content).toBe('theirs\n')
  })

  it('keeps the edits made here when asked', async () => {
    const { api, disk, external } = fakeDisk()
    const session = await open(api)
    session.edit('mine\n')
    external('theirs\n')
    await session.diskChanged()
    await session.keepMine()
    expect(disk.content).toBe('mine\n')
    expect(session.state).toMatchObject({ conflict: false, save: 'saved' })
  })

  it('takes the disk version when asked', async () => {
    const { api, external } = fakeDisk()
    const session = await open(api)
    session.edit('mine\n')
    external('theirs\n')
    await session.diskChanged()
    session.useDisk()
    expect(session.text).toBe('theirs\n')
    expect(session.state).toMatchObject({ conflict: false, save: 'saved', revision: 2 })
  })

  it('opens a conflict when a save finds the file changed', async () => {
    const { api, external } = fakeDisk()
    const session = await open(api)
    session.edit('mine\n')
    external('theirs\n')
    await vi.advanceTimersByTimeAsync(500)
    expect(session.state.conflict).toBe(true)
  })

  it('keeps unsaved text when the file is deleted, and says so', async () => {
    const { api, external } = fakeDisk()
    const session = await open(api)
    session.edit('mine\n')
    external(null)
    await session.diskChanged()
    expect(session.state).toMatchObject({ status: 'ready', save: 'gone' })
    expect(session.text).toBe('mine\n')
  })

  it('shows a deleted file as missing when nothing was unsaved', async () => {
    const { api, external } = fakeDisk()
    const session = await open(api)
    external(null)
    await session.diskChanged()
    expect(session.state.status).toBe('missing')
    external('back\n')
    await session.diskChanged()
    expect(session.state.status).toBe('ready')
    expect(session.text).toBe('back\n')
  })

  it('says when the disk refused a save', async () => {
    const { api } = fakeDisk()
    vi.mocked(api).write.mockRejectedValueOnce(new Error('disk full'))
    const session = await open(api)
    session.edit('mine\n')
    await vi.advanceTimersByTimeAsync(500)
    expect(session.state.save).toBe('failed')
  })

  it('saves pending edits when disposed', async () => {
    const { api, disk } = fakeDisk()
    const session = await open(api)
    const listener = vi.fn()
    session.subscribe(listener)
    session.edit('last\n')
    await session.dispose()
    expect(disk.content).toBe('last\n')
    listener.mockClear()
    session.edit('ignored\n')
    expect(listener).not.toHaveBeenCalled()
  })
})

import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/settings'
import { SettingsStore } from './settings-store'

describe('SettingsStore', () => {
  let dir: string
  let file: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'meu-terminal-settings-'))
    file = join(dir, 'nested', 'settings.json')
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('starts with the defaults when there is no file', async () => {
    expect(await new SettingsStore(file).load()).toEqual(DEFAULT_SETTINGS)
  })

  it('persists updates across instances', async () => {
    await new SettingsStore(file).update({ theme: 'light' })
    expect((await new SettingsStore(file).load()).theme).toBe('light')
  })

  it('falls back to the defaults when the file is corrupt', async () => {
    const store = new SettingsStore(join(dir, 'settings.json'))
    await writeFile(join(dir, 'settings.json'), '{ not json', 'utf8')
    expect(await store.load()).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps the last write when updates overlap', async () => {
    const store = new SettingsStore(file)
    await Promise.all([store.update({ theme: 'light' }), store.update({ theme: 'dark' })])
    const saved: unknown = JSON.parse(await readFile(file, 'utf8'))
    expect(saved).toMatchObject({ theme: 'dark' })
    expect(store.current.theme).toBe('dark')
  })

  it('leaves no temporary files behind', async () => {
    await new SettingsStore(file).update({ theme: 'light' })
    expect(await readdir(join(dir, 'nested'))).toEqual(['settings.json'])
  })
})

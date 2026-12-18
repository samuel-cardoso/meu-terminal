import { describe, expect, it } from 'vitest'
import { spellUnder } from './paths'

describe('spellUnder', () => {
  it('moves a real path back under the folder as the project spells it', () => {
    expect(
      spellUnder(
        '/private/var/code/aurora-api/src/a.ts',
        '/private/var/code/aurora-api',
        '/var/code/aurora-api'
      )
    ).toBe('/var/code/aurora-api/src/a.ts')
  })

  it('leaves other files and same-named neighbours alone', () => {
    expect(spellUnder('/tmp/notes.md', '/private/var/aurora', '/var/aurora')).toBe('/tmp/notes.md')
    expect(spellUnder('/private/var/aurora-2/a.ts', '/private/var/aurora', '/var/aurora')).toBe(
      '/private/var/aurora-2/a.ts'
    )
    expect(spellUnder('/code/a.ts', '/code', '/code')).toBe('/code/a.ts')
  })
})

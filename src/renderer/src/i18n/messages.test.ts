import { describe, expect, it } from 'vitest'
import { catalogs, resolveLocale } from './messages'

describe('resolveLocale', () => {
  it('picks Portuguese for any Portuguese system language', () => {
    expect(resolveLocale(['pt-BR', 'en-US'])).toBe('pt-BR')
    expect(resolveLocale(['en-US', 'pt-PT'])).toBe('pt-BR')
  })

  it('falls back to English', () => {
    expect(resolveLocale(['de-DE'])).toBe('en')
    expect(resolveLocale([])).toBe('en')
  })
})

it('has every string in every language', () => {
  const keys = Object.keys(catalogs.en).sort()
  for (const catalog of Object.values(catalogs)) {
    expect(Object.keys(catalog).sort()).toEqual(keys)
    for (const value of Object.values(catalog)) {
      const call = value as (first: never, second: never) => string
      const texts =
        typeof value === 'function'
          ? [
              call(1 as never, 1 as never),
              call(0 as never, 2 as never),
              call(3 as never, 0 as never)
            ]
          : typeof value === 'string'
            ? [value]
            : Object.values(value)
      for (const text of texts) expect(text.trim()).not.toBe('')
    }
  }
})

import { describe, expect, it } from 'vitest'
import { isAppUrl, isExternalWebUrl } from './navigation'

describe('isAppUrl', () => {
  const devUrl = 'http://localhost:5173/'
  const prodUrl = 'file:///Applications/Meu%20Terminal.app/out/renderer/index.html'

  it('allows the dev server origin only', () => {
    expect(isAppUrl('http://localhost:5173/#/x', devUrl)).toBe(true)
    expect(isAppUrl('http://localhost:5174/', devUrl)).toBe(false)
    expect(isAppUrl('https://example.com/', devUrl)).toBe(false)
  })

  it('allows the bundled page only', () => {
    expect(isAppUrl(`${prodUrl}#settings`, prodUrl)).toBe(true)
    expect(isAppUrl('file:///etc/passwd', prodUrl)).toBe(false)
    expect(isAppUrl('https://example.com/', prodUrl)).toBe(false)
  })

  it('rejects malformed input', () => {
    expect(isAppUrl('not a url', devUrl)).toBe(false)
  })
})

describe('isExternalWebUrl', () => {
  it('accepts http and https only', () => {
    expect(isExternalWebUrl('https://example.com')).toBe(true)
    expect(isExternalWebUrl('http://example.com')).toBe(true)
    expect(isExternalWebUrl('file:///etc/passwd')).toBe(false)
    expect(isExternalWebUrl('javascript:alert(1)')).toBe(false)
    expect(isExternalWebUrl('smb://server/share')).toBe(false)
  })
})

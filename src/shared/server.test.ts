import { describe, expect, it } from 'vitest'
import {
  findServerUrl,
  packageManagerFor,
  parseServerCommand,
  stripAnsi,
  suggestServerCommand
} from './server'

describe('parseServerCommand', () => {
  it('keeps one trimmed line', () => {
    expect(parseServerCommand('  npm run dev ')).toBe('npm run dev')
  })

  it('rejects empty, multi-line or oversized commands', () => {
    expect(parseServerCommand('   ')).toBeNull()
    expect(parseServerCommand('npm run dev\nrm -rf ~')).toBeNull()
    expect(parseServerCommand('x'.repeat(501))).toBeNull()
    expect(parseServerCommand(42)).toBeNull()
  })
})

describe('suggestServerCommand', () => {
  const pkg = (scripts: Record<string, string>) => ({ name: 'aurora-api', scripts })

  it('prefers the dev script', () => {
    expect(suggestServerCommand(pkg({ start: 'node .', dev: 'vite' }), [])).toBe('npm run dev')
  })

  it('falls back to start, serve or develop', () => {
    expect(suggestServerCommand(pkg({ start: 'node .' }), [])).toBe('npm start')
    expect(suggestServerCommand(pkg({ serve: 'x' }), [])).toBe('npm run serve')
    expect(suggestServerCommand(pkg({ develop: 'x' }), [])).toBe('npm run develop')
  })

  it('uses the package manager the lockfile points to', () => {
    const scripts = pkg({ dev: 'vite' })
    expect(suggestServerCommand(scripts, ['pnpm-lock.yaml'])).toBe('pnpm dev')
    expect(suggestServerCommand(scripts, ['yarn.lock'])).toBe('yarn dev')
    expect(suggestServerCommand(scripts, ['bun.lockb'])).toBe('bun run dev')
    expect(packageManagerFor(['package-lock.json'])).toBe('npm')
  })

  it('gives nothing without a likely script', () => {
    expect(suggestServerCommand(pkg({ test: 'vitest' }), [])).toBeNull()
    expect(suggestServerCommand({}, [])).toBeNull()
    expect(suggestServerCommand(null, [])).toBeNull()
  })
})

describe('findServerUrl', () => {
  it('reads the Local line from Vite, even with colors', () => {
    const out =
      '\x1b[32m  VITE v6.0.3  ready in 412 ms\x1b[39m\r\n\r\n' +
      '  \x1b[32m➜\x1b[39m  \x1b[1mLocal\x1b[22m:   \x1b[36mhttp://localhost:\x1b[1m5173\x1b[22m/\x1b[39m\r\n' +
      '  \x1b[32m➜\x1b[39m  \x1b[1mNetwork\x1b[22m: http://192.168.0.4:5173/\r\n'
    expect(findServerUrl(out)).toBe('http://localhost:5173/')
  })

  it('reads plain "listening on" lines', () => {
    expect(findServerUrl('Server listening on http://127.0.0.1:3000.')).toBe(
      'http://127.0.0.1:3000/'
    )
  })

  it('turns 0.0.0.0 into localhost', () => {
    expect(findServerUrl('ready - started server on 0.0.0.0:3000, url: http://0.0.0.0:3000')).toBe(
      'http://localhost:3000/'
    )
  })

  it('prefers the Local line over other addresses', () => {
    const out = 'docs at http://localhost:9000/docs\n - Local:        http://localhost:3001\n'
    expect(findServerUrl(out)).toBe('http://localhost:3001/')
  })

  it('ignores remote addresses and text without a port', () => {
    expect(findServerUrl('see https://example.com:443/docs')).toBeNull()
    expect(findServerUrl('http://localhost is down')).toBeNull()
  })

  it('strips escape codes', () => {
    expect(stripAnsi('\x1b[1;32mok\x1b[0m \x1b]0;title\x07done')).toBe('ok done')
  })
})

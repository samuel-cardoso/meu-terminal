import { describe, expect, it } from 'vitest'
import { buildShellEnv, resolveShell } from './shell-env'

describe('resolveShell', () => {
  it('uses $SHELL as a login shell', () => {
    expect(resolveShell({ SHELL: '/opt/homebrew/bin/fish' }, 'darwin')).toEqual({
      file: '/opt/homebrew/bin/fish',
      args: ['-l']
    })
  })

  it('falls back to zsh on macOS', () => {
    expect(resolveShell({}, 'darwin').file).toBe('/bin/zsh')
    expect(resolveShell({ SHELL: 'zsh' }, 'darwin').file).toBe('/bin/zsh')
  })

  it('uses COMSPEC or PowerShell on Windows', () => {
    expect(resolveShell({}, 'win32')).toEqual({ file: 'powershell.exe', args: [] })
  })
})

describe('buildShellEnv', () => {
  it('identifies the terminal and keeps the user environment', () => {
    const env = buildShellEnv(
      { PATH: '/usr/bin', HOME: '/Users/ada', LANG: 'pt_BR.UTF-8' },
      {
        appVersion: '1.2.3'
      }
    )
    expect(env).toMatchObject({
      PATH: '/usr/bin',
      HOME: '/Users/ada',
      LANG: 'pt_BR.UTF-8',
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      TERM_PROGRAM: 'MeuTerminal',
      TERM_PROGRAM_VERSION: '1.2.3'
    })
  })

  it('tells the Claude Code status line bridge where to write, and only ours', () => {
    const env = buildShellEnv(
      { MEU_TERMINAL_STATUS_DIR: '/elsewhere' },
      { appVersion: '1', statusDir: '/data/agent-status' }
    )
    expect(env.MEU_TERMINAL_STATUS_DIR).toBe('/data/agent-status')
    expect(
      buildShellEnv({ MEU_TERMINAL_STATUS_DIR: '/x' }, { appVersion: '1' })
    ).not.toHaveProperty('MEU_TERMINAL_STATUS_DIR')
  })

  it('removes Electron and tooling variables', () => {
    const env = buildShellEnv(
      { ELECTRON_RUN_AS_NODE: '1', ELECTRON_RENDERER_URL: 'x', NODE_OPTIONS: '--inspect' },
      { appVersion: '0' }
    )
    expect(env).not.toHaveProperty('ELECTRON_RUN_AS_NODE')
    expect(env).not.toHaveProperty('ELECTRON_RENDERER_URL')
    expect(env).not.toHaveProperty('NODE_OPTIONS')
  })

  it('sets a UTF-8 locale when none is set', () => {
    expect(buildShellEnv({}, { appVersion: '0' }).LANG).toBe('en_US.UTF-8')
    expect(buildShellEnv({ LC_ALL: 'C' }, { appVersion: '0' }).LANG).toBeUndefined()
  })
})

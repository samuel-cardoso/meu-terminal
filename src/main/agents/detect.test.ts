import { describe, expect, it } from 'vitest'
import { agentKindOf, findAgent, findQuestion, parseProcessList, plainText } from './detect'

describe('parseProcessList', () => {
  it('reads pid, parent and command line', () => {
    expect(
      parseProcessList('  10     1 /bin/zsh -l\n 11 10 node /usr/lib/x.js --flag\nbad\n')
    ).toEqual([
      { pid: 10, ppid: 1, args: '/bin/zsh -l' },
      { pid: 11, ppid: 10, args: 'node /usr/lib/x.js --flag' }
    ])
  })
})

describe('agentKindOf', () => {
  it.each([
    ['claude', 'claude'],
    ['/opt/homebrew/bin/claude --resume', 'claude'],
    ['node /usr/local/lib/node_modules/@anthropic-ai/claude-code/cli.js', 'claude'],
    ['codex', 'codex'],
    ['node /usr/lib/node_modules/@openai/codex/bin/codex.js', 'codex'],
    ['/Users/ana/.local/bin/codex exec "fix tests"', 'codex']
  ])('knows %s', (args, kind) => {
    expect(agentKindOf(args)).toBe(kind)
  })

  it.each(['grep claude', 'vim notes/claude.md', 'node server.js', 'claude-helper', '/bin/zsh -l'])(
    'ignores %s',
    (args) => {
      expect(agentKindOf(args)).toBeNull()
    }
  )
})

describe('findAgent', () => {
  it('finds the agent below a shell, not in other shells', () => {
    const processes = parseProcessList(
      [
        '100 1 /bin/zsh -l',
        '101 100 claude',
        '102 101 /bin/bash -c npm test',
        '200 1 /bin/zsh -l',
        '201 200 vim'
      ].join('\n')
    )
    expect(findAgent(100, processes)).toEqual({ pid: 101, kind: 'claude' })
    expect(findAgent(200, processes)).toBeNull()
  })
})

describe('findQuestion', () => {
  it('finds an approval question with the line above it', () => {
    const screen =
      '\x1b[2K\x1b[1G╭──────────────╮\r\n│ Bash command │\r\n│   npm test   │\r\n│ \x1b[1mDo you want to proceed?\x1b[22m │\r\n│ ❯ 1. Yes │'
    expect(findQuestion(screen)).toBe('npm test · Do you want to proceed?')
  })

  it('reads Codex wording too', () => {
    expect(findQuestion('$ rm -rf dist\nWould you like to run the following command?\n')).toBe(
      '$ rm -rf dist · Would you like to run the following command?'
    )
  })

  it('stays quiet without a question', () => {
    expect(findQuestion('Running tests… 12 passed\n')).toBeNull()
  })

  it('turns escape codes into spaces', () => {
    expect(plainText('a\x1b[31mb\x1b]0;title\x07c\r\nd')).toBe('a b c\nd')
  })
})

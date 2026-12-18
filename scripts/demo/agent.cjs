#!/usr/bin/env node
/**
 * A stand-in for an AI coding agent, for the README screenshots. Saved as
 * `claude` or `codex`, it writes a made-up session log where that agent
 * would, prints what the agent would print and keeps running. Nothing here
 * talks to any real service.
 */
const fs = require('node:fs')
const path = require('node:path')

const kind = path.basename(process.argv[1] ?? '')
const home = process.env.HOME ?? ''
const cwd = fs.realpathSync(process.cwd())
const now = Date.now()
const ago = (minutes) => new Date(now - minutes * 60_000).toISOString()
const file = (relative) => path.join(cwd, relative)
const writeLog = (log, entries) => {
  fs.mkdirSync(path.dirname(log), { recursive: true })
  fs.writeFileSync(log, entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n')
}

if (kind === 'claude') {
  const tool = (minutes, name, input) => ({
    type: 'assistant',
    timestamp: ago(minutes),
    message: { role: 'assistant', content: [{ type: 'tool_use', name, input }] }
  })
  const dir = path.join(home, '.claude', 'projects', cwd.replace(/[^A-Za-z0-9]/g, '-'))
  writeLog(path.join(dir, 'demo-session.jsonl'), [
    {
      type: 'user',
      timestamp: ago(8),
      message: { role: 'user', content: 'Add rate limits to the orbits route' }
    },
    tool(7.5, 'Read', { file_path: file('src/routes/orbits.ts') }),
    tool(7, 'Grep', { pattern: 'rateLimit' }),
    tool(5.5, 'Edit', { file_path: file('src/routes/orbits.ts') }),
    tool(4, 'Write', { file_path: file('src/routes/orbits.test.ts') }),
    tool(2.5, 'Bash', { command: 'npm test -- orbits' }),
    tool(1, 'Edit', { file_path: file('docs/launch-notes.md') })
  ])
  process.stdout.write(
    '\r\n  Bash command\r\n\r\n    npm run lint -- --fix\r\n\r\n' +
      '  Do you want to proceed?\r\n  > 1. Yes\r\n    2. No\r\n'
  )
} else {
  const day = new Date(now)
  const pad = (n) => String(n).padStart(2, '0')
  const dir = path.join(
    home,
    '.codex',
    'sessions',
    String(day.getFullYear()),
    pad(day.getMonth() + 1),
    pad(day.getDate())
  )
  const item = (minutes, payload) => ({ type: 'response_item', timestamp: ago(minutes), payload })
  const run = (minutes, command) =>
    item(minutes, {
      type: 'function_call',
      name: 'shell',
      arguments: JSON.stringify({ command: ['bash', '-lc', command] })
    })
  writeLog(path.join(dir, 'rollout-demo.jsonl'), [
    { type: 'session_meta', timestamp: ago(6), payload: { cwd } },
    item(6, {
      type: 'message',
      role: 'user',
      content: [{ type: 'input_text', text: 'Write tests for the stars catalog' }]
    }),
    run(5.5, 'cat src/lib/stars.ts'),
    item(3.5, {
      type: 'custom_tool_call',
      name: 'apply_patch',
      input: '*** Begin Patch\n*** Update File: src/lib/stars.test.ts\n*** End Patch'
    }),
    run(1.5, 'npx vitest run src/lib/stars.test.ts')
  ])
  // Keep printing, the way a busy agent does.
  let step = 0
  setInterval(() => {
    step += 1
    process.stdout.write(`\r  Running tests${'.'.repeat((step % 3) + 1)}   `)
  }, 700)
}

process.stdin.on('data', () => undefined)
setInterval(() => undefined, 1000)

import { describe, expect, it } from 'vitest'
import { parseLsofCwd, processCwd } from './shell-cwd'

describe('parseLsofCwd', () => {
  it('reads the path line', () => {
    expect(parseLsofCwd('p4242\nfcwd\nn/Users/demo/code/aurora-api\n')).toBe(
      '/Users/demo/code/aurora-api'
    )
    expect(parseLsofCwd('p4242\n')).toBeNull()
  })
})

describe('processCwd', () => {
  it.runIf(process.platform === 'linux')('finds where a process is on Linux', async () => {
    expect(await processCwd(process.pid)).toBe(process.cwd())
  })

  it('gives up on nonsense', async () => {
    expect(await processCwd(-1)).toBeNull()
    expect(await processCwd(process.pid, 'win32')).toBeNull()
  })
})

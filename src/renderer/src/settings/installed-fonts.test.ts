import { describe, expect, it } from 'vitest'
import { installedFonts } from './installed-fonts'

/** A canvas where only the named fonts change how wide the sample is. */
function fakeContext(installed: string[]) {
  return {
    font: '',
    measureText(this: { font: string }) {
      const hit = installed.some((name) => this.font.includes(`'${name}'`))
      const base = this.font.endsWith('sans-serif') ? 500 : 520
      return { width: hit ? 610 : base } as TextMetrics
    }
  }
}

describe('installedFonts', () => {
  it('lists JetBrains Mono and the fonts the computer has', () => {
    expect(installedFonts(fakeContext(['Menlo', 'Fira Code']))).toEqual([
      'jetbrains-mono',
      'menlo',
      'fira-code'
    ])
  })

  it('falls back to the bundled font without a canvas', () => {
    expect(installedFonts(null)).toEqual(['jetbrains-mono'])
  })
})

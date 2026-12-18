import { describe, expect, it } from 'vitest'
import { createCodeStore, DEFAULT_CODE_VIEW, viewOfCode } from './code'

describe('code store', () => {
  it('starts every tab on the code with the cursor at the top', () => {
    const store = createCodeStore()
    expect(viewOfCode(store.getState(), 'tab-1')).toEqual(DEFAULT_CODE_VIEW)
    expect(viewOfCode(store.getState(), null)).toEqual(DEFAULT_CODE_VIEW)
  })

  it('switches between code and changes per tab', () => {
    const store = createCodeStore()
    store.getState().toggleMode('tab-1')
    expect(viewOfCode(store.getState(), 'tab-1').mode).toBe('changes')
    expect(viewOfCode(store.getState(), 'tab-2').mode).toBe('code')
    store.getState().setMode('tab-1', 'code')
    expect(viewOfCode(store.getState(), 'tab-1').mode).toBe('code')
  })

  it('keeps the cursor and save state, and forgets closed tabs', () => {
    const store = createCodeStore()
    store.getState().setCursor('tab-1', 12, 4)
    store.getState().setSave('tab-1', 'saving')
    expect(viewOfCode(store.getState(), 'tab-1')).toMatchObject({
      line: 12,
      column: 4,
      save: 'saving'
    })
    const before = store.getState().views
    store.getState().setCursor('tab-1', 12, 4)
    expect(store.getState().views).toBe(before)
    store.getState().forget('tab-1')
    expect(store.getState().views).toEqual({})
  })

  it('remembers which agent a file was opened for', () => {
    const store = createCodeStore()
    store.getState().setOrigin('tab-1', { agent: 'Codex', team: 'g1' })
    expect(viewOfCode(store.getState(), 'tab-1').origin).toEqual({ agent: 'Codex', team: 'g1' })
    store.getState().setOrigin('tab-1', null)
    expect(viewOfCode(store.getState(), 'tab-1').origin).toBeNull()
  })
})

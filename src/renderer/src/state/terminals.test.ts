import { describe, expect, it } from 'vitest'
import { activeKeyOf, createTerminalsStore, tabsOf, terminalsOf } from './terminals'

const active = (store: ReturnType<typeof createTerminalsStore>) => activeKeyOf(store.getState())

describe('terminals store', () => {
  it('opens tabs and focuses the newest', () => {
    const store = createTerminalsStore()
    const first = store.getState().newTab()
    const second = store.getState().newTab()
    expect(store.getState().tabs.map((tab) => tab.key)).toEqual([first, second])
    expect(active(store)).toBe(second)
  })

  it('focuses the neighbour when the active tab closes', () => {
    const store = createTerminalsStore()
    const a = store.getState().newTab()
    const b = store.getState().newTab()
    const c = store.getState().newTab()
    store.getState().select(b)
    store.getState().closeActive()
    expect(active(store)).toBe(c)
    store.getState().closeTab(c)
    expect(active(store)).toBe(a)
    store.getState().closeTab(a)
    expect(active(store)).toBeNull()
  })

  it('cycles with next and previous', () => {
    const store = createTerminalsStore()
    const a = store.getState().newTab()
    store.getState().newTab()
    const c = store.getState().newTab()
    store.getState().next()
    expect(active(store)).toBe(a)
    store.getState().previous()
    expect(active(store)).toBe(c)
  })

  it('selects by position, with 9 meaning the last tab', () => {
    const store = createTerminalsStore()
    const a = store.getState().newTab()
    store.getState().newTab()
    const c = store.getState().newTab()
    store.getState().selectIndex(1)
    expect(active(store)).toBe(a)
    store.getState().selectIndex(9)
    expect(active(store)).toBe(c)
    store.getState().selectIndex(5)
    expect(active(store)).toBe(c)
  })

  it('ignores empty titles', () => {
    const store = createTerminalsStore({ defaultTitle: 'zsh' })
    const key = store.getState().newTab()
    store.getState().setTitle(key, '   ')
    expect(store.getState().tabs[0]?.title).toBe('zsh')
    store.getState().setTitle(key, ' ~/code ')
    expect(store.getState().tabs[0]?.title).toBe('~/code')
  })

  describe('with projects', () => {
    it('opens a first tab the first time a project is shown', () => {
      const store = createTerminalsStore()
      store.getState().showProject('p1')
      expect(tabsOf(store.getState(), 'p1')).toHaveLength(1)
      expect(store.getState().tabs[0]?.projectId).toBe('p1')
    })

    it('keeps each project’s tabs and selection when switching', () => {
      const store = createTerminalsStore()
      store.getState().showProject(null)
      const home = store.getState().newTab()
      store.getState().showProject('p1')
      const p1 = store.getState().newTab()
      expect(tabsOf(store.getState(), null)).toHaveLength(2)
      expect(tabsOf(store.getState(), 'p1')).toHaveLength(2)

      store.getState().showProject(null)
      expect(active(store)).toBe(home)
      store.getState().showProject('p1')
      expect(active(store)).toBe(p1)
      expect(store.getState().tabs).toHaveLength(4)
    })

    it('moves only through the tabs of the project on screen', () => {
      const store = createTerminalsStore()
      store.getState().showProject(null)
      store.getState().showProject('p1')
      const [first] = tabsOf(store.getState(), 'p1')
      store.getState().newTab()
      store.getState().next()
      expect(active(store)).toBe(first?.key)
      store.getState().selectIndex(9)
      expect(tabsOf(store.getState(), 'p1').at(-1)?.key).toBe(active(store))
    })

    it('closes every tab of a removed project', () => {
      const store = createTerminalsStore()
      store.getState().showProject('p1')
      store.getState().newTab()
      store.getState().showProject(null)
      store.getState().closeProject('p1')
      expect(tabsOf(store.getState(), 'p1')).toEqual([])
      expect(store.getState().activeByProject.p1).toBeUndefined()
      expect(tabsOf(store.getState(), null)).toHaveLength(1)
    })

    it('leaves a project empty when its last tab closes', () => {
      const store = createTerminalsStore()
      store.getState().showProject('p1')
      store.getState().closeActive()
      expect(tabsOf(store.getState(), 'p1')).toEqual([])
      expect(active(store)).toBeNull()
    })
  })

  describe('file tabs', () => {
    it('opens a file once per project and shows it again when asked', () => {
      const store = createTerminalsStore()
      store.getState().showProject('p1')
      const shell = active(store)
      const file = store.getState().openFile('src/routes/orbits.ts')
      expect(active(store)).toBe(file)
      store.getState().select(shell ?? '')
      expect(store.getState().openFile('src/routes/orbits.ts')).toBe(file)
      expect(active(store)).toBe(file)
      expect(tabsOf(store.getState(), 'p1').map((tab) => [tab.kind, tab.title, tab.path])).toEqual([
        ['terminal', 'shell', null],
        ['file', 'orbits.ts', 'src/routes/orbits.ts']
      ])
      expect(terminalsOf(store.getState(), 'p1')).toHaveLength(1)
    })

    it('moves a home-folder shell into a project, where it is the selected tab', () => {
      const store = createTerminalsStore()
      store.getState().showProject(null)
      const first = active(store) ?? ''
      store.getState().newTab()
      const moved = active(store) ?? ''
      store.getState().setPty(moved, 'pty-7')
      store.getState().moveTab(moved, 'p1')
      expect(tabsOf(store.getState(), null).map((tab) => tab.key)).toEqual([first])
      expect(activeKeyOf({ ...store.getState(), projectId: null })).toBe(first)
      expect(tabsOf(store.getState(), 'p1').map((tab) => [tab.key, tab.ptyId])).toEqual([
        [moved, 'pty-7']
      ])
      // Showing the project for the first time adds no second shell.
      store.getState().showProject('p1')
      expect(tabsOf(store.getState(), 'p1')).toHaveLength(1)
      expect(active(store)).toBe(moved)
    })

    it('keeps home-folder files of different shell folders apart', () => {
      const store = createTerminalsStore()
      store.getState().showProject(null)
      const first = store.getState().openFile('README.md', 'shell-1')
      const second = store.getState().openFile('README.md', 'shell-2')
      expect(second).not.toBe(first)
      expect(store.getState().openFile('README.md', 'shell-1')).toBe(first)
      expect(tabsOf(store.getState(), null).map((tab) => tab.filesId)).toEqual([
        undefined,
        'shell-1',
        'shell-2'
      ])
    })

    it('keeps the same path in another project apart', () => {
      const store = createTerminalsStore()
      store.getState().showProject('p1')
      const first = store.getState().openFile('README.md')
      store.getState().showProject('p2')
      const second = store.getState().openFile('README.md')
      expect(second).not.toBe(first)
    })

    it('keeps the file name as the title when the shell reports one', () => {
      const store = createTerminalsStore()
      store.getState().showProject('p1')
      const file = store.getState().openFile('docs/launch-notes.md')
      store.getState().setTitle(file, 'vim')
      expect(store.getState().tabs.find((tab) => tab.key === file)?.title).toBe('launch-notes.md')
    })
  })

  it('notes the shell process of terminal tabs only', () => {
    const store = createTerminalsStore()
    store.getState().showProject('p1')
    const shell = store.getState().tabs[0]?.key ?? ''
    const file = store.getState().openFile('README.md')
    store.getState().setPty(shell, 'pty-7')
    store.getState().setPty(file, 'pty-8')
    expect(store.getState().tabs.map((tab) => tab.ptyId)).toEqual(['pty-7', null])
  })
})

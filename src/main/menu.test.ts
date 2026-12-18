import { describe, expect, it, vi } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'

vi.mock('electron', () => ({ app: { name: 'Meu Terminal' }, Menu: {} }))

const { buildMenuTemplate, menuLocale } = await import('./menu')

function flatten(items: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
  return items.flatMap((entry) => [
    entry,
    ...(Array.isArray(entry.submenu) ? flatten(entry.submenu) : [])
  ])
}

describe('buildMenuTemplate', () => {
  it('sends commands for the terminal shortcuts', () => {
    const send = vi.fn()
    const items = flatten(
      buildMenuTemplate(send, { platform: 'darwin', isDev: false, locale: 'en' })
    )
    const byAccelerator = (accelerator: string) =>
      items.find((entry) => entry.accelerator === accelerator)

    const newTab = byAccelerator('CmdOrCtrl+T')
    expect(newTab?.label).toBe('New Tab')
    ;(newTab?.click as () => void)()
    expect(send).toHaveBeenLastCalledWith('tabs.new')

    ;(byAccelerator('CmdOrCtrl+3')?.click as () => void)()
    expect(send).toHaveBeenLastCalledWith('tabs.select.3')

    const shortcuts: [string, string][] = [
      ['CmdOrCtrl+O', 'projects.add'],
      ['CmdOrCtrl+K', 'palette.open'],
      ['CmdOrCtrl+,', 'settings.open'],
      ['CmdOrCtrl+B', 'sidebar.toggle'],
      ['CmdOrCtrl+Shift+]', 'tabs.next'],
      ['CmdOrCtrl+R', 'server.restart'],
      ['CmdOrCtrl+Shift+R', 'server.startStop'],
      ['CmdOrCtrl+D', 'view.split'],
      ['CmdOrCtrl+Alt+3', 'view.agents']
    ]
    for (const [accelerator, command] of shortcuts) {
      ;(byAccelerator(accelerator)?.click as () => void)()
      expect(send).toHaveBeenLastCalledWith(command)
    }
    // Control-Tab is left to the shell and the apps in it.
    expect(byAccelerator('Ctrl+Tab')).toBeUndefined()
  })

  it('never gives two items the same shortcut', () => {
    for (const platform of ['darwin', 'linux'] as const) {
      const accelerators = flatten(
        buildMenuTemplate(vi.fn(), { platform, isDev: true, locale: 'en' })
      )
        .map((entry) => entry.accelerator)
        .filter((accelerator) => accelerator !== undefined)
      expect(new Set(accelerators).size).toBe(accelerators.length)
    }
  })

  it('leaves Ctrl with a letter to the shell outside the Mac', () => {
    const items = flatten(
      buildMenuTemplate(vi.fn(), { platform: 'linux', isDev: false, locale: 'en' })
    )
    const shortcut = (id: string) => items.find((entry) => entry.id === id)?.accelerator
    expect(shortcut('server.restart')).toBe('Ctrl+Shift+R')
    expect(shortcut('view.split')).toBe('Ctrl+Shift+D')
    expect(shortcut('server.startStop')).toBe('Ctrl+Alt+Shift+R')
    expect(shortcut('tabs.select.2')).toBe('CmdOrCtrl+2')
  })

  it('shows developer tools only in development', () => {
    const roles = (isDev: boolean) =>
      flatten(buildMenuTemplate(vi.fn(), { platform: 'linux', isDev, locale: 'en' })).map(
        (entry) => entry.role
      )
    expect(roles(true)).toContain('toggleDevTools')
    expect(roles(false)).not.toContain('toggleDevTools')
  })

  it('adds the app menu only on macOS', () => {
    const labels = (platform: NodeJS.Platform) =>
      buildMenuTemplate(vi.fn(), { platform, isDev: false, locale: 'en' }).map(
        (entry) => entry.label
      )
    expect(labels('darwin')).toEqual(['Meu Terminal', 'File', 'Edit', 'View', 'Window'])
    expect(labels('linux')).toEqual(['File', 'Edit', 'View', 'Window'])
  })

  it('names the Mac menus in Portuguese', () => {
    const template = buildMenuTemplate(vi.fn(), {
      platform: 'darwin',
      isDev: false,
      locale: 'pt-BR'
    })
    expect(template.map((entry) => entry.label)).toEqual([
      'Meu Terminal',
      'Arquivo',
      'Editar',
      'Visualizar',
      'Janela'
    ])
    const roles = flatten(template).filter((entry) => entry.role !== undefined)
    expect(roles.every((entry) => typeof entry.label === 'string')).toBe(true)
    expect(roles.find((entry) => entry.role === 'copy')?.label).toBe('Copiar')
  })
})

describe('Check for Updates', () => {
  const find = (template: MenuItemConstructorOptions[]) =>
    flatten(template).find((entry) => entry.id === 'app.checkForUpdates')

  it('shows in the app menu only when the app can update itself', () => {
    const onCheckForUpdates = vi.fn()
    const options = { platform: 'darwin', isDev: false, locale: 'pt-BR' } as const
    const item = find(buildMenuTemplate(vi.fn(), { ...options, onCheckForUpdates }))
    expect(item?.label).toBe('Procurar atualizações…')
    ;(item?.click as () => void)()
    expect(onCheckForUpdates).toHaveBeenCalledOnce()

    expect(find(buildMenuTemplate(vi.fn(), options))).toBeUndefined()
  })
})

describe('menuLocale', () => {
  it('uses Portuguese for any Portuguese system language', () => {
    expect(menuLocale(['pt-BR'])).toBe('pt-BR')
    expect(menuLocale(['en-US', 'pt-PT'])).toBe('pt-BR')
    expect(menuLocale(['en-US'])).toBe('en')
  })
})

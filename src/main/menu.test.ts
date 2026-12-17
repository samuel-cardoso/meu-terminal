import { describe, expect, it, vi } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'

vi.mock('electron', () => ({ app: {}, Menu: {} }))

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
      ['CmdOrCtrl+K', 'projects.quickOpen'],
      ['CmdOrCtrl+B', 'sidebar.toggle'],
      ['Ctrl+Tab', 'projects.previous'],
      ['CmdOrCtrl+Shift+]', 'tabs.next']
    ]
    for (const [accelerator, command] of shortcuts) {
      ;(byAccelerator(accelerator)?.click as () => void)()
      expect(send).toHaveBeenLastCalledWith(command)
    }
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
    const first = (platform: NodeJS.Platform) =>
      buildMenuTemplate(vi.fn(), { platform, isDev: false, locale: 'en' })[0]?.role
    expect(first('darwin')).toBe('appMenu')
    expect(first('linux')).toBeUndefined()
  })
})

describe('menuLocale', () => {
  it('uses Portuguese for any Portuguese system language', () => {
    expect(menuLocale(['pt-BR'])).toBe('pt-BR')
    expect(menuLocale(['en-US', 'pt-PT'])).toBe('pt-BR')
    expect(menuLocale(['en-US'])).toBe('en')
  })
})

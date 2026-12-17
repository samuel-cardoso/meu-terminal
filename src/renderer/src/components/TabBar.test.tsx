import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { activeKeyOf, createTerminalsStore } from '@renderer/state/terminals'
import { installFakeApi } from '@renderer/test/fake-api'
import { TabBar } from './TabBar'

function setup() {
  const store = createTerminalsStore({ defaultTitle: 'zsh' })
  act(() => {
    store.getState().newTab()
    store.getState().newTab()
  })
  render(<TabBar store={store} />)
  return store
}

describe('TabBar', () => {
  beforeEach(() => {
    installFakeApi()
  })

  it('lists the tabs with the newest selected', () => {
    setup()
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(2)
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[0]).toHaveAttribute('tabindex', '-1')
  })

  it('moves between tabs with the arrow keys', async () => {
    const store = setup()
    const tabs = screen.getAllByRole('tab')
    tabs[1]?.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(activeKeyOf(store.getState())).toBe(store.getState().tabs[0]?.key)
    expect(screen.getAllByRole('tab')[0]).toHaveFocus()
  })

  it('opens and closes tabs with the buttons', async () => {
    const store = setup()
    await userEvent.click(screen.getByRole('button', { name: 'New tab' }))
    expect(store.getState().tabs).toHaveLength(3)
    const [firstClose] = screen.getAllByRole('button', { name: 'Close tab zsh' })
    if (!firstClose) throw new Error('No close button')
    await userEvent.click(firstClose)
    expect(store.getState().tabs).toHaveLength(2)
  })

  it('shows only the tabs of the project on screen', () => {
    const store = setup()
    act(() => {
      store.getState().showProject('p1')
    })
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    act(() => {
      store.getState().showProject(null)
    })
    expect(screen.getAllByRole('tab')).toHaveLength(2)
  })
})

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeApi } from '@renderer/test/fake-api'
import type { UsageLinkResult, UsageSnapshot } from '@shared/usage'
import { UsageChip } from './UsageChip'

const HOUR = 3_600_000
// A fixed morning, so "in 2 h" never crosses midnight into a date.
const now = new Date(2026, 5, 10, 9, 0).getTime()

const linked: UsageSnapshot = {
  claudeLinked: true,
  tools: [
    {
      tool: 'claude',
      model: 'Lyra',
      session: { usedPercent: 23.4, resetsAt: now + 2 * HOUR },
      week: { usedPercent: 92, resetsAt: now + 50 * HOUR },
      updatedAt: now - 60_000
    },
    {
      tool: 'codex',
      model: 'codex-test',
      session: { usedPercent: 75, resetsAt: now - 1000 },
      week: null,
      updatedAt: now - 10 * 60_000
    }
  ]
}

function setup(snapshot: UsageSnapshot, prefer: 'claude' | 'codex' | null = null) {
  const onLinkClaude = vi.fn(() => Promise.resolve<UsageLinkResult>('linked'))
  const onUnlinkClaude = vi.fn(() => Promise.resolve<UsageLinkResult>('unlinked'))
  render(
    <UsageChip
      snapshot={snapshot}
      prefer={prefer}
      onLinkClaude={onLinkClaude}
      onUnlinkClaude={onUnlinkClaude}
    />
  )
  return { onLinkClaude, onUnlinkClaude }
}

describe('UsageChip', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    installFakeApi()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the model and both limits, colored by how much is used', () => {
    setup(linked, 'claude')
    const chip = screen.getByRole('button', { name: /^Claude Code, Lyra/ })
    expect(chip).toHaveAccessibleName(
      'Claude Code, Lyra, 5-hour session 23% used, Week 92% used. Show plan limits'
    )
    expect(within(chip).getByText('5h 23%')).toHaveAttribute('data-level', 'ok')
    expect(within(chip).getByText('7d 92%')).toHaveAttribute('data-level', 'high')
    // The tool's own logo, hidden from screen readers since the name says it.
    const logo = chip.querySelector('svg[data-tool]')
    expect(logo).toHaveAttribute('data-tool', 'claude')
    expect(logo).toHaveAttribute('aria-hidden', 'true')
  })

  it('counts a window that already reset as unused', () => {
    setup(linked, 'codex')
    const chip = screen.getByRole('button', { name: /^Codex/ })
    expect(within(chip).getByText('5h 0%')).toHaveAttribute('data-level', 'ok')
    expect(chip.querySelector('svg[data-tool]')).toHaveAttribute('data-tool', 'codex')
  })

  it('opens a panel with when each limit starts over, and closes with Escape', async () => {
    const user = userEvent.setup()
    setup(linked, 'claude')
    const chip = screen.getByRole('button', { name: /Show plan limits/ })
    await user.click(chip)
    const panel = screen.getByRole('dialog', { name: 'Plan limits' })
    const claude = within(panel).getByRole('region', { name: 'Claude Code' })
    expect(within(claude).getByRole('meter', { name: '5-hour session' })).toHaveAttribute(
      'aria-valuenow',
      '23'
    )
    expect(within(claude).getByText(/^Resets at .+ · in 2 h$/)).toBeInTheDocument()
    expect(within(claude).getByText(/^Resets .+ · in 2 d/)).toBeInTheDocument()
    expect(within(claude).getByText('Updated 1 min ago')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(chip).toHaveFocus()
  })

  it('offers to set up Claude Code when it is not linked, and to undo it when it is', async () => {
    const user = userEvent.setup()
    const { onLinkClaude } = setup({ tools: [], claudeLinked: false })
    await user.click(screen.getByRole('button', { name: /^Plan limits\. Show plan limits$/ }))
    const panel = screen.getByRole('dialog', { name: 'Plan limits' })
    expect(within(panel).getByText(/passes its limits only to a status line/)).toBeInTheDocument()
    expect(within(panel).getByText(/Shows up once you use Codex/)).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Set up' }))
    expect(onLinkClaude).toHaveBeenCalledOnce()
  })

  it('waits for the next reply once linked, and says when setup failed', async () => {
    const user = userEvent.setup()
    const onUnlinkClaude = vi.fn(() => Promise.resolve<UsageLinkResult>('failed'))
    render(
      <UsageChip
        snapshot={{ tools: [], claudeLinked: true }}
        prefer={null}
        onLinkClaude={vi.fn()}
        onUnlinkClaude={onUnlinkClaude}
      />
    )
    await user.click(screen.getByRole('button', { name: /Show plan limits/ }))
    expect(screen.getByText(/Shows up after Claude Code’s next reply/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo setup' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t change/)
  })
})

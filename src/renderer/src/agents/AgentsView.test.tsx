import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AgentInfo } from '@shared/agents'
import type { Project } from '@shared/projects'
import { AgentsView } from './AgentsView'
import type { AgentRow } from './rows'

const NOW = 1_000_000

const project: Project = {
  id: 'p1',
  name: 'aurora-api',
  path: '/code/aurora-api',
  color: 'blue',
  groupId: null
}

function row(name: string, change: Partial<AgentInfo>): AgentRow {
  const info: AgentInfo = {
    ptyId: `pty-${name}`,
    kind: 'claude',
    status: 'working',
    task: 'Add rate limits to the orbits route',
    question: null,
    waitingSince: null,
    files: [],
    startedAt: NOW - 120_000,
    lastActivityAt: NOW - 3_000,
    events: [],
    ...change
  }
  return { info, name, tabKey: `tab-${name}`, tabTitle: 'zsh', projectId: 'p1', project }
}

const working = row('Claude Code', {
  files: ['/code/aurora-api/src/orbits.ts', '/tmp/notes.txt'],
  events: [{ at: NOW - 60_000, text: 'Edit src/orbits.ts' }]
})
const waiting = row('Codex', {
  kind: 'codex',
  status: 'waiting',
  question: 'Run npm test? · Do you want to proceed?',
  waitingSince: NOW - 30_000,
  lastActivityAt: NOW - 40_000
})

function setup(rows: AgentRow[] = [working, waiting]) {
  const props = {
    onAnswer: vi.fn(),
    onOpenFile: vi.fn(),
    onOpenTerminal: vi.fn()
  }
  render(
    <AgentsView rows={rows} team={false} label="Agents of aurora-api" active now={NOW} {...props} />
  )
  return props
}

describe('AgentsView', () => {
  it('shows who works and who waits, and starts on the one who waits', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Agents of aurora-api' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Claude Code, working/ })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
    expect(screen.getByRole('button', { name: /Codex, waiting for you/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(
      screen.getByText('Run npm test? · Do you want to proceed?', { selector: 'p' })
    ).toBeInTheDocument()
    expect(screen.getByText('1 agent waiting for you')).toBeInTheDocument()
  })

  it('answers from the keyboard and from the buttons', async () => {
    const { onAnswer } = setup()
    await userEvent.keyboard('s')
    expect(onAnswer).toHaveBeenLastCalledWith(waiting, 'yes')
    await userEvent.click(screen.getByRole('button', { name: /Not now/ }))
    expect(onAnswer).toHaveBeenLastCalledWith(waiting, 'no')
  })

  it("moves with the arrows, and doesn't answer for an agent that isn't asking", async () => {
    const { onAnswer, onOpenFile } = setup()
    await userEvent.keyboard('{ArrowUp}')
    expect(screen.getByRole('button', { name: /Claude Code, working/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await userEvent.keyboard('s')
    expect(onAnswer).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'src/orbits.ts' }))
    expect(onOpenFile).toHaveBeenCalledWith(working, 'src/orbits.ts')
    expect(screen.getByText('/tmp/notes.txt')).toBeInTheDocument()
    await userEvent.keyboard('r')
    expect(screen.getByRole('button', { name: /Codex, waiting/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })

  it('switches to the timeline with t and holds still with space', async () => {
    setup()
    await userEvent.keyboard('t')
    const timeline = screen.getByRole('group', { name: 'Last 10 minutes' })
    expect(within(timeline).getByRole('button', { name: /Claude Code/ })).toBeInTheDocument()
    await userEvent.keyboard(' ')
    expect(screen.getByText('paused')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resume' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('lets the details grow from the line above them, and shows whole steps', async () => {
    const user = userEvent.setup()
    // jsdom lays nothing out: every box reads 200 px tall.
    const tall = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200)
    const long = `Bash: git for-each-ref --sort=-committerdate --format='%(refname)' ${'x'.repeat(200)}`
    setup([row('Claude Code', { events: [{ at: NOW - 1000, text: long }] })])
    const steps = screen.getByRole('heading', { name: 'Latest steps' }).parentElement
    if (!steps) throw new Error('no steps list')
    expect(within(steps).getByText(long)).toBeInTheDocument()

    const handle = screen.getByRole('separator', { name: 'Details height' })
    const panel = steps.parentElement?.parentElement
    handle.focus()
    await user.keyboard('{ArrowUp}')
    expect(panel).toHaveStyle({ height: '224px' })
    // Never taller than leaves the list 120 px.
    await user.keyboard('{Home}')
    expect(panel).toHaveStyle({ height: '280px' })
    await user.keyboard('{Enter}')
    expect(panel?.style.height).toBe('')
    tall.mockRestore()
  })

  it('says how to start an agent when none runs', () => {
    setup([])
    expect(screen.getByText('No agent is running here.')).toBeInTheDocument()
  })
})

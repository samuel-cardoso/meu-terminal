import { describe, expect, it } from 'vitest'
import type { AgentInfo } from '@shared/agents'
import type { Project } from '@shared/projects'
import type { TerminalTab } from '@renderer/state/terminals'
import { agentRows, changedByAgents, relativeTo, waitingByProject } from './rows'

const project: Project = {
  id: 'p1',
  name: 'aurora-api',
  path: '/code/aurora-api',
  color: 'blue',
  groupId: 'g1'
}

const tab = (key: string, ptyId: string | null, projectId: string | null = 'p1'): TerminalTab => ({
  key,
  title: 'zsh',
  projectId,
  kind: 'terminal',
  path: null,
  ptyId,
  cwd: null
})

const agent = (ptyId: string, change: Partial<AgentInfo> = {}): AgentInfo => ({
  ptyId,
  kind: 'claude',
  status: 'working',
  task: null,
  question: null,
  waitingSince: null,
  files: [],
  startedAt: 0,
  lastActivityAt: 0,
  events: [],
  ...change
})

describe('agent rows', () => {
  it('puts each agent by its tab and project, numbering twins', () => {
    const rows = agentRows(
      [agent('pty-2'), agent('pty-1'), agent('pty-9'), agent('pty-3', { kind: 'codex' })],
      [tab('a', 'pty-1'), tab('b', 'pty-2'), tab('c', 'pty-3', null), tab('d', null)],
      [project]
    )
    expect(rows.map((row) => [row.name, row.tabKey, row.project?.name ?? null])).toEqual([
      ['Claude Code', 'a', 'aurora-api'],
      ['Claude Code 2', 'b', 'aurora-api'],
      ['Codex', 'c', null]
    ])
  })

  it('counts who waits for you, by project', () => {
    const rows = agentRows(
      [agent('pty-1', { status: 'waiting' }), agent('pty-2', { status: 'waiting' })],
      [tab('a', 'pty-1'), tab('b', 'pty-2', null)],
      [project]
    )
    expect([...waitingByProject(rows)]).toEqual([
      ['p1', 1],
      ['', 1]
    ])
  })

  it('names the agent that changed each file of the project last', () => {
    const rows = agentRows(
      [
        agent('pty-1', { files: ['/code/aurora-api/src/a.ts', '/tmp/x'], lastActivityAt: 1 }),
        agent('pty-2', { kind: 'codex', files: ['/code/aurora-api/src/a.ts'], lastActivityAt: 2 })
      ],
      [tab('a', 'pty-1'), tab('b', 'pty-2')],
      [project]
    )
    expect([...changedByAgents(rows, project)]).toEqual([['src/a.ts', 'Codex']])
  })

  it('tells paths inside a folder from those outside', () => {
    expect(relativeTo('/code/aurora-api/README.md', '/code/aurora-api')).toBe('README.md')
    expect(relativeTo('/code/aurora-api-2/README.md', '/code/aurora-api')).toBeNull()
    expect(relativeTo('/code/aurora-api/', '/code/aurora-api/')).toBeNull()
  })
})

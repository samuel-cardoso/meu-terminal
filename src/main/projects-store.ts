import { parseProjectsState, type Project, type ProjectsState } from '@shared/projects'
import { readJsonFile, WriteQueue, writeJsonFileAtomic } from './json-file'

/** Keeps the project list in projects.json, validated on the way in and out. */
export class ProjectsStore {
  #state: ProjectsState = parseProjectsState(undefined)
  readonly #writes = new WriteQueue()

  constructor(private readonly filePath: string) {}

  get current(): ProjectsState {
    return this.#state
  }

  find(id: string): Project | undefined {
    return this.#state.projects.find((project) => project.id === id)
  }

  async load(): Promise<ProjectsState> {
    this.#state = parseProjectsState(await readJsonFile(this.filePath))
    return this.#state
  }

  /** Replaces the whole list. Invalid entries are dropped, not saved. */
  async save(input: unknown): Promise<ProjectsState> {
    const snapshot = parseProjectsState(input)
    this.#state = snapshot
    await this.#writes.run(() => writeJsonFileAtomic(this.filePath, snapshot))
    return snapshot
  }

  /** Resolves once pending writes are on disk, so quitting can wait for them. */
  whenIdle(): Promise<void> {
    return this.#writes.idle()
  }
}

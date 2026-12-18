import { createContext, useContext } from 'react'
import type { ProjectsStoreHook } from './projects'

export const ProjectsContext = createContext<ProjectsStoreHook | null>(null)

export function useProjectsStore(): ProjectsStoreHook {
  const store = useContext(ProjectsContext)
  if (!store) throw new Error('useProjectsStore must be used inside <ProjectsContext>')
  return store
}

import { create } from 'zustand'
import type { Project } from '../model/types'

// Edits arrive in slice 4 through commands and history; until then this store only
// replaces the whole project.
interface ProjectState {
  project: Project | null
  openProject(project: Project): void
  closeProject(): void
}

export const useProjectStore = create<ProjectState>()((set) => ({
  project: null,
  openProject: (project) => {
    set({ project })
  },
  closeProject: () => {
    set({ project: null })
  },
}))

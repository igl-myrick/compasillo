import { create } from 'zustand'
import { emptyHistory, type History } from '../model/history'
import type { Project } from '../model/types'
import { useSelectionStore } from './selection-store'

// Edits go through performEdit in editing.ts, which calls commit with the new project
// and history. History lasts for the session: opening or closing a project resets it.
interface ProjectState {
  project: Project | null
  history: History
  openProject(project: Project): void
  closeProject(): void
  commit(project: Project, history: History): void
}

export const useProjectStore = create<ProjectState>()((set) => ({
  project: null,
  history: emptyHistory(),
  openProject: (project) => {
    set({ project, history: emptyHistory() })
    useSelectionStore.getState().clear()
  },
  closeProject: () => {
    set({ project: null, history: emptyHistory() })
    useSelectionStore.getState().clear()
  },
  commit: (project, history) => {
    set({ project, history })
  },
}))

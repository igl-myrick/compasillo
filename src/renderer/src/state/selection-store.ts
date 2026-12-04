// Selection and insertion point are UI state: never saved, and changing them is not an
// edit, so they never create undo steps. This store must not import project-store
// (project-store clears it when a project opens or closes).
import { create } from 'zustand'

export type InsertionPoint = { tick: number; pitch: number }

interface SelectionState {
  selection: readonly string[]
  insertion: InsertionPoint | null
  setSelection(ids: readonly string[]): void
  setInsertion(point: InsertionPoint | null): void
  clear(): void
}

export const useSelectionStore = create<SelectionState>()((set) => ({
  selection: [],
  insertion: null,
  setSelection: (selection) => {
    set({ selection })
  },
  setInsertion: (insertion) => {
    set({ insertion })
  },
  clear: () => {
    set({ selection: [], insertion: null })
  },
}))

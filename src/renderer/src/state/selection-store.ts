// Selection and insertion point are UI state: never saved, and changing them is not an
// edit, so they never create undo steps. This store must not import project-store
// (project-store clears it when a project opens or closes).
import { create } from 'zustand'
import type { ClipboardNote } from '../model/commands/clipboard'

export type InsertionPoint = { tick: number; pitch: number }

interface SelectionState {
  selection: readonly string[]
  insertion: InsertionPoint | null
  /** The in-app clipboard (D23): session only, not the system clipboard. */
  clipboard: readonly ClipboardNote[]
  setSelection(ids: readonly string[]): void
  setInsertion(point: InsertionPoint | null): void
  setClipboard(notes: readonly ClipboardNote[]): void
  clear(): void
}

export const useSelectionStore = create<SelectionState>()((set) => ({
  selection: [],
  insertion: null,
  clipboard: [],
  setSelection: (selection) => {
    set({ selection })
  },
  setInsertion: (insertion) => {
    set({ insertion })
  },
  setClipboard: (clipboard) => {
    set({ clipboard })
  },
  clear: () => {
    set({ selection: [], insertion: null })
  },
}))

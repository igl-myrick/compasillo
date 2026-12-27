// Selection and insertion point are UI state: never saved, and changing them is not an
// edit, so they never create undo steps. This store must not import project-store
// (project-store clears it when a project opens or closes).
import { create } from 'zustand'
import type { ClipboardNote } from '../model/commands/clipboard'

export type InsertionPoint = { tick: number; pitch: number }

interface SelectionState {
  selection: readonly string[]
  /** The empty spot last clicked. Read it through shownInsertion or editing's targetTick. */
  insertion: InsertionPoint | null
  /**
   * The playhead is where the user is working, so paste goes there even with notes
   * selected (D23): since the last play or seek, or since everything was cleared.
   */
  atPlayhead: boolean
  /** The in-app clipboard (D23): session only, not the system clipboard. */
  clipboard: readonly ClipboardNote[]
  /** For the app's own selecting (after an edit, undo): the insertion point is kept. */
  setSelection(ids: readonly string[]): void
  /** The user selected notes themselves, which forgets the insertion point. */
  pickNotes(ids: readonly string[]): void
  setInsertion(point: InsertionPoint | null): void
  /** After a play or a seek. The selection stays. */
  moveToPlayhead(): void
  setClipboard(notes: readonly ClipboardNote[]): void
  clear(): void
}

export const useSelectionStore = create<SelectionState>()((set) => ({
  selection: [],
  insertion: null,
  atPlayhead: true,
  clipboard: [],
  setSelection: (selection) => {
    set({ selection })
  },
  pickNotes: (selection) => {
    set({ selection, insertion: null, atPlayhead: false })
  },
  setInsertion: (insertion) => {
    set(insertion ? { insertion, atPlayhead: false } : { insertion })
  },
  moveToPlayhead: () => {
    set({ insertion: null, atPlayhead: true })
  },
  setClipboard: (clipboard) => {
    set({ clipboard })
  },
  clear: () => {
    set({ selection: [], insertion: null, atPlayhead: true })
  },
}))

/** The insertion point to show: it hides while notes are selected, so only one place looks current. */
export const shownInsertion = (
  s: Pick<SelectionState, 'selection' | 'insertion'>,
): InsertionPoint | null => (s.selection.length > 0 ? null : s.insertion)

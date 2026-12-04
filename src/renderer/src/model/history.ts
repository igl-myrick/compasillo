// The one undo/redo stack (D13), built from command patches. Each step stores the
// selection before and after it. Selection-only changes and empty edits never
// become steps. History lasts for the session only.
import { applyPatches, type Patch } from 'immer'
import './immer'
import type { Project } from './types'

export type Selection = readonly string[]

export type HistoryEntry = {
  patches: Patch[]
  inversePatches: Patch[]
  selectionBefore: Selection
  selectionAfter: Selection
}

export type History = { past: readonly HistoryEntry[]; future: readonly HistoryEntry[] }

type Step = { history: History; project: Project; selection: Selection }

export const emptyHistory = (): History => ({ past: [], future: [] })

/** Clears the redo stack. Entries with no patches are ignored. */
export const record = (history: History, entry: HistoryEntry): History =>
  entry.patches.length === 0 ? history : { past: [...history.past, entry], future: [] }

export const canUndo = (history: History): boolean => history.past.length > 0
export const canRedo = (history: History): boolean => history.future.length > 0

/** A restored selection may name notes that no longer exist; keep only real ones. */
const existing = (project: Project, selection: Selection): Selection => {
  const ids = new Set(project.tracks.flatMap((t) => t.notes.map((n) => n.id)))
  return selection.filter((id) => ids.has(id))
}

export const undo = (history: History, project: Project): Step | null => {
  const entry = history.past[history.past.length - 1]
  if (!entry) return null
  const restored = applyPatches(project, entry.inversePatches)
  return {
    history: { past: history.past.slice(0, -1), future: [entry, ...history.future] },
    project: restored,
    selection: existing(restored, entry.selectionBefore),
  }
}

export const redo = (history: History, project: Project): Step | null => {
  const entry = history.future[0]
  if (!entry) return null
  const restored = applyPatches(project, entry.patches)
  return {
    history: { past: [...history.past, entry], future: history.future.slice(1) },
    project: restored,
    selection: existing(restored, entry.selectionAfter),
  }
}

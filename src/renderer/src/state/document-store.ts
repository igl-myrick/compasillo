// The open document's file state. Unsaved changes are derived from the history, not
// tracked by hand: undoing back to the save point makes the arrangement clean again.
import { useSyncExternalStore } from 'react'
import { create } from 'zustand'
import type { History, HistoryEntry } from '../model/history'
import type { Project } from '../model/types'
import { useProjectStore } from './project-store'
import { useUiStore } from './ui-store'
import { useViewStore } from './view-store'

interface DocumentState {
  /** The file this arrangement was opened from or saved to; null before the first save. */
  path: string | null
  /** The newest history entry when last saved or opened; null = the empty history. */
  savedEntry: HistoryEntry | null
  neverSaved: boolean
  /** Loading repaired overlaps or migrated the file (LoadResult.needsSave). */
  needsSave: boolean
  markNew(): void
  markOpened(path: string, needsSave: boolean): void
  markSaved(path: string): void
  reset(): void
}

const newest = (history: History): HistoryEntry | null =>
  history.past[history.past.length - 1] ?? null

const currentEntry = (): HistoryEntry | null => newest(useProjectStore.getState().history)

const initial = { path: null, savedEntry: null, neverSaved: false, needsSave: false }

export const useDocumentStore = create<DocumentState>()((set) => ({
  ...initial,
  markNew: () => {
    set({ path: null, savedEntry: currentEntry(), neverSaved: true, needsSave: false })
  },
  markOpened: (path, needsSave) => {
    set({ path, savedEntry: currentEntry(), neverSaved: false, needsSave })
  },
  markSaved: (path) => {
    set({ path, savedEntry: currentEntry(), neverSaved: false, needsSave: false })
  },
  reset: () => {
    set(initial)
  },
}))

const dirtyFrom = (doc: DocumentState, history: History): boolean =>
  doc.neverSaved || doc.needsSave || newest(history) !== doc.savedEntry

export const isDirty = (): boolean =>
  useProjectStore.getState().project !== null &&
  dirtyFrom(useDocumentStore.getState(), useProjectStore.getState().history)

const subscribeBoth = (onChange: () => void): (() => void) => {
  const offProject = useProjectStore.subscribe(onChange)
  const offDocument = useDocumentStore.subscribe(onChange)
  return () => {
    offProject()
    offDocument()
  }
}

/** For React: re-renders only when the answer changes. */
export const useIsDirty = (): boolean => useSyncExternalStore(subscribeBoth, isDirty)

/** Opens a project in the editor: new when `opened` is absent, else from that file. */
export const startArrangement = (
  project: Project,
  opened?: { path: string; needsSave: boolean },
): void => {
  useProjectStore.getState().openProject(project)
  if (opened) useDocumentStore.getState().markOpened(opened.path, opened.needsSave)
  else useDocumentStore.getState().markNew()
  useViewStore.getState().resetForProject(project)
  // A notice about the previous arrangement doesn't carry over.
  useUiStore.getState().dismissBanner()
  useUiStore.getState().setScreen('editor')
}

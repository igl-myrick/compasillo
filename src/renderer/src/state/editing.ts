// The edit session: the only way the UI changes the project. Commands are pure; this
// glues them to the stores, history and selection.
import { copyNotes, pasteNotes } from '../model/commands/clipboard'
import { deleteNotes } from '../model/commands/notes'
import type { Command, CommandResult } from '../model/commands/types'
import type { Note } from '../model/types'
import { canRedo, canUndo, record, redo, undo } from '../model/history'
import { randomId } from './ids'
import { playback } from './playback'
import { useProjectStore } from './project-store'
import { snapStartTick } from '../render/snapping'
import { shownInsertion, useSelectionStore } from './selection-store'
import { useViewStore } from './view-store'

const NO_PROJECT: CommandResult = { ok: false, reason: 'invalid', detail: 'No project is open' }

const NOTHING_SELECTED: CommandResult = { ok: false, reason: 'invalid', detail: 'Nothing to copy' }
const NOTHING_TO_PASTE: CommandResult = { ok: false, reason: 'invalid', detail: 'Nothing to paste' }

const run = <A>(command: Command<A>, args: A): CommandResult => {
  const { project } = useProjectStore.getState()
  return project ? command(project, args, { newId: randomId }) : NO_PROJECT
}

/** Runs a command; on success records an undo step, commits and updates the selection. */
export const performEdit = <A>(
  command: Command<A>,
  args: A,
  select: 'created' | readonly string[] | 'keep' = 'keep',
): CommandResult => {
  const result = run(command, args)
  if (!result.ok) return result
  const { history } = useProjectStore.getState()
  const selectionBefore = useSelectionStore.getState().selection
  const selectionAfter =
    select === 'created' ? result.createdIds : select === 'keep' ? selectionBefore : select
  useProjectStore.getState().commit(
    result.project,
    record(history, {
      patches: result.patches,
      inversePatches: result.inversePatches,
      selectionBefore,
      selectionAfter,
    }),
  )
  useSelectionStore.getState().setSelection(selectionAfter)
  return result
}

/** Runs a command against the current project and keeps nothing: for drag previews. */
export const tryEdit = <A>(command: Command<A>, args: A): CommandResult => run(command, args)

const selectedNotes = (): { trackId: string; notes: ReturnType<typeof copyNotes> } | null => {
  const { project } = useProjectStore.getState()
  const ids = useSelectionStore.getState().selection
  const track = project?.tracks[0]
  if (!project || !track || ids.length === 0) return null
  const notes = copyNotes(project, ids)
  return notes.length > 0 ? { trackId: track.id, notes } : null
}

/** Not an edit: nothing changes in the project and no undo step is made. */
export const copySelection = (): void => {
  const picked = selectedNotes()
  if (picked) useSelectionStore.getState().setClipboard(picked.notes)
}

/**
 * Copies, then deletes: one undo step brings the notes back. The insertion point goes to
 * the earliest note, so pasting straight away puts them back too.
 */
export const cutSelection = (): CommandResult => {
  const picked = selectedNotes()
  if (!picked) return NOTHING_SELECTED
  useSelectionStore.getState().setClipboard(picked.notes)
  const first = earliestSelected()
  const result = performEdit(deleteNotes, { noteIds: useSelectionStore.getState().selection }, [])
  if (result.ok && first) {
    useSelectionStore.getState().setInsertion({ tick: first.startTick, pitch: first.pitch })
  }
  return result
}

const earliestSelected = (): Note | null => {
  const ids = new Set(useSelectionStore.getState().selection)
  const notes = useProjectStore.getState().project?.tracks[0]?.notes ?? []
  return notes
    .filter((n) => ids.has(n.id))
    .reduce<Note | null>((a, n) => (!a || n.startTick < a.startTick ? n : a), null)
}

/** Where the user is working (D23): the earliest selected note, else the insertion point. */
export const targetTick = (): number | null =>
  earliestSelected()?.startTick ?? shownInsertion(useSelectionStore.getState())?.tick ?? null

/** Where a paste goes (D23): where the user is working, else the playhead. */
export const pasteTick = (): number => {
  const target = useSelectionStore.getState().atPlayhead ? null : targetTick()
  if (target !== null) return target
  const meters = useProjectStore.getState().project?.meterChanges ?? []
  return snapStartTick(meters, playback.positionTick(), useViewStore.getState().gridSetting())
}

export const pasteClipboard = (): CommandResult => {
  const { clipboard } = useSelectionStore.getState()
  const track = useProjectStore.getState().project?.tracks[0]
  if (!track || clipboard.length === 0) return NOTHING_TO_PASTE
  return performEdit(pasteNotes, { trackId: track.id, clipboard, atTick: pasteTick() }, 'created')
}

/** Pastes a copy of the selection right after its last end tick; the copies are selected. */
export const duplicateSelection = (): CommandResult => {
  const picked = selectedNotes()
  const track = useProjectStore.getState().project?.tracks[0]
  if (!picked || !track) return NOTHING_SELECTED
  const ids = new Set(useSelectionStore.getState().selection)
  const atTick = Math.max(
    ...track.notes.filter((n) => ids.has(n.id)).map((n) => n.startTick + n.durationTicks),
  )
  return performEdit(pasteNotes, { trackId: track.id, clipboard: picked.notes, atTick }, 'created')
}

export const undoEdit = (): void => {
  const { project, history } = useProjectStore.getState()
  if (!project) return
  const step = undo(history, project)
  if (!step) return
  useProjectStore.getState().commit(step.project, step.history)
  useSelectionStore.getState().setSelection(step.selection)
}

export const redoEdit = (): void => {
  const { project, history } = useProjectStore.getState()
  if (!project) return
  const step = redo(history, project)
  if (!step) return
  useProjectStore.getState().commit(step.project, step.history)
  useSelectionStore.getState().setSelection(step.selection)
}

export const canUndoEdit = (): boolean => canUndo(useProjectStore.getState().history)
export const canRedoEdit = (): boolean => canRedo(useProjectStore.getState().history)

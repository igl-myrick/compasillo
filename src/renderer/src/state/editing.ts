// The edit session: the only way the UI changes the project. Commands are pure; this
// glues them to the stores, history and selection.
import type { Command, CommandResult } from '../model/commands/types'
import { canRedo, canUndo, record, redo, undo } from '../model/history'
import { randomId } from './ids'
import { useProjectStore } from './project-store'
import { useSelectionStore } from './selection-store'

/** Replaced by a store in slice 5. */
export const ACTIVE_HAND = 'right'

const NO_PROJECT: CommandResult = { ok: false, reason: 'invalid', detail: 'No project is open' }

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

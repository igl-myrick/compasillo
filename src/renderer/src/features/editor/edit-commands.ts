// The Edit menu's commands, registered while the Editor is mounted.
import { registerCommand } from '../../app/app-commands'
import type { CommandContext } from '../../app/commands'
import { deleteNotes } from '../../model/commands/notes'
import { canRedoEdit, canUndoEdit, performEdit, redoEdit, undoEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { useUiStore } from '../../state/ui-store'

const whenOpen = (ctx: CommandContext): boolean => ctx.hasArrangement

export const registerEditCommands = (): (() => void) => {
  const offs = [
    registerCommand('edit.undo', undoEdit, {
      isEnabled: (ctx) => whenOpen(ctx) && canUndoEdit(),
    }),
    registerCommand('edit.redo', redoEdit, {
      isEnabled: (ctx) => whenOpen(ctx) && canRedoEdit(),
    }),
    registerCommand(
      'edit.selectAll',
      () => {
        const track = useProjectStore.getState().project?.tracks[0]
        if (track) useSelectionStore.getState().setSelection(track.notes.map((n) => n.id))
      },
      { isEnabled: whenOpen },
    ),
    registerCommand(
      'edit.delete',
      () => {
        const noteIds = useSelectionStore.getState().selection
        performEdit(deleteNotes, { noteIds }, [])
      },
      { isEnabled: (ctx) => whenOpen(ctx) && useSelectionStore.getState().selection.length > 0 },
    ),
    // A drawer is closed before anything is deselected (D23).
    registerCommand('edit.deselect', () => {
      const ui = useUiStore.getState()
      if (ui.drawer !== null) ui.closeDrawer()
      else useSelectionStore.getState().clear()
    }),
  ]
  return () => {
    for (const off of offs) off()
  }
}

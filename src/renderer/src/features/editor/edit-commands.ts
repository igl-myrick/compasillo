// The Edit menu's commands, registered while the Editor is mounted.
import { registerCommand } from '../../app/app-commands'
import type { CommandContext, CommandPayload } from '../../app/commands'

import { assignHand, flipHands } from '../../model/commands/hands'
import { deleteNotes, moveNotes } from '../../model/commands/notes'
import {
  canRedoEdit,
  canUndoEdit,
  copySelection,
  cutSelection,
  duplicateSelection,
  pasteClipboard,
  performEdit,
  redoEdit,
  undoEdit,
} from '../../state/editing'
import { useAudioStore } from '../../state/audio'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import { baseOf, gridForCommand, isTriplet } from './grid-choice'
import { lengthForCommand, lengthGrid } from './length-choice'
import { DEFAULT_SPLIT_PITCH, clampSplitPitch } from './split'
import { arrowDelta } from './nudge'
import { flashRefusal } from './refusal-flash'
import { openAddChange } from '../markers/marker-actions'

const whenOpen = (ctx: CommandContext): boolean => ctx.hasArrangement

const hasSelection = (ctx: CommandContext): boolean =>
  whenOpen(ctx) && useSelectionStore.getState().selection.length > 0

/** An arrow key moves the selection; a refusal flashes what it would have hit. */
const nudge =
  (far: boolean) =>
  (payload?: CommandPayload): void => {
    const project = useProjectStore.getState().project
    const key = payload?.key
    if (!project || !key) return
    const noteIds = useSelectionStore.getState().selection
    const view = useViewStore.getState()
    const { deltaTick, deltaPitch } = arrowDelta(
      key,
      view.orientation,
      far,
      project,
      noteIds,
      view.grid,
    )
    if (deltaTick === 0 && deltaPitch === 0) return
    flashRefusal(performEdit(moveNotes, { noteIds, deltaTick, deltaPitch }), 'selection')
  }

const GRID_BASES = [
  'grid.64th',
  'grid.32nd',
  'grid.16th',
  'grid.eighth',
  'grid.quarter',
  'grid.half',
  'grid.whole',
] as const

const registerGridCommands = (): Array<() => void> => {
  const view = (): ReturnType<typeof useViewStore.getState> => useViewStore.getState()
  const choose = (id: (typeof GRID_BASES)[number] | 'grid.triplet') => (): void => {
    view().setGrid(gridForCommand(id, view().grid))
  }
  return [
    ...GRID_BASES.map((id) => {
      // The id's base is what its own grid value would be with triplet off.
      const base = baseOf(gridForCommand(id, '16th'))
      return registerCommand(id, choose(id), {
        isEnabled: whenOpen,
        isChecked: () => baseOf(view().grid) === base,
      })
    }),
    registerCommand('grid.triplet', choose('grid.triplet'), {
      isEnabled: (ctx) => whenOpen(ctx) && baseOf(view().grid) !== 'whole',
      isChecked: () => isTriplet(view().grid),
    }),
    registerCommand(
      'grid.snap',
      () => {
        view().toggleSnap()
      },
      { isEnabled: whenOpen, isChecked: () => view().snap },
    ),
  ]
}

const LENGTH_BASES = [
  'length.64th',
  'length.32nd',
  'length.16th',
  'length.eighth',
  'length.quarter',
  'length.half',
  'length.whole',
] as const

const registerLengthCommands = (): Array<() => void> => {
  const view = (): ReturnType<typeof useViewStore.getState> => useViewStore.getState()
  const current = (): ReturnType<typeof lengthGrid> => lengthGrid(view().newNoteTicks)
  const choose = (id: (typeof LENGTH_BASES)[number] | 'length.triplet') => (): void => {
    view().setNewNoteTicks(lengthForCommand(id, view().newNoteTicks))
  }
  return [
    ...LENGTH_BASES.map((id) => {
      const base = lengthGrid(lengthForCommand(id, 0))
      return registerCommand(id, choose(id), {
        isEnabled: whenOpen,
        // A length that is no grid value (a dotted quarter, say) checks nothing.
        isChecked: () => {
          const grid = current()
          return grid !== null && base !== null && baseOf(grid) === baseOf(base)
        },
      })
    }),
    registerCommand('length.triplet', choose('length.triplet'), {
      isEnabled: (ctx) => {
        const grid = current()
        return whenOpen(ctx) && grid !== null && baseOf(grid) !== 'whole'
      },
      isChecked: () => {
        const grid = current()
        return grid !== null && isTriplet(grid)
      },
    }),
  ]
}

const registerHandCommands = (): Array<() => void> => {
  const view = (): ReturnType<typeof useViewStore.getState> => useViewStore.getState()
  const selected = (): readonly string[] => useSelectionStore.getState().selection
  return [
    registerCommand(
      'hand.active.left',
      () => {
        view().setActiveHand('left')
      },
      { isEnabled: whenOpen, isChecked: () => view().activeHand === 'left' },
    ),
    registerCommand(
      'hand.active.right',
      () => {
        view().setActiveHand('right')
      },
      { isEnabled: whenOpen, isChecked: () => view().activeHand === 'right' },
    ),
    registerCommand(
      'hand.active.flip',
      () => {
        view().setActiveHand(view().activeHand === 'left' ? 'right' : 'left')
      },
      { isEnabled: whenOpen },
    ),
    registerCommand(
      'hand.set.left',
      () => {
        performEdit(assignHand, { noteIds: selected(), hand: 'left' })
      },
      { isEnabled: hasSelection },
    ),
    registerCommand(
      'hand.set.right',
      () => {
        performEdit(assignHand, { noteIds: selected(), hand: 'right' })
      },
      { isEnabled: hasSelection },
    ),
    registerCommand(
      'hand.set.unassigned',
      () => {
        performEdit(assignHand, { noteIds: selected(), hand: null })
      },
      { isEnabled: hasSelection },
    ),
    registerCommand(
      'notes.split',
      () => {
        const layout = useProjectStore.getState().project?.layout
        if (!layout) return
        useUiStore.getState().openSplit(clampSplitPitch(DEFAULT_SPLIT_PITCH, layout))
      },
      { isEnabled: hasSelection },
    ),
    // Split previews the current selection; any other selection closes it.
    useSelectionStore.subscribe((s, prev) => {
      if (s.selection !== prev.selection) useUiStore.getState().closeSplit()
    }),
    registerCommand(
      'hand.set.flip',
      () => {
        performEdit(flipHands, { noteIds: selected() })
      },
      { isEnabled: hasSelection },
    ),
  ]
}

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
    registerCommand('edit.copy', copySelection, { isEnabled: hasSelection }),
    registerCommand(
      'edit.cut',
      () => {
        cutSelection()
      },
      { isEnabled: hasSelection },
    ),
    registerCommand(
      'edit.paste',
      () => {
        flashRefusal(pasteClipboard(), 'selection')
      },
      { isEnabled: (ctx) => whenOpen(ctx) && useSelectionStore.getState().clipboard.length > 0 },
    ),
    registerCommand(
      'edit.duplicate',
      () => {
        flashRefusal(duplicateSelection(), 'selection')
      },
      { isEnabled: hasSelection },
    ),
    registerCommand('edit.addChange', openAddChange, { isEnabled: whenOpen }),
    registerCommand('edit.nudge', nudge(false), { isEnabled: hasSelection }),
    registerCommand('edit.nudgeFar', nudge(true), { isEnabled: hasSelection }),
    ...registerLengthCommands(),
    ...registerGridCommands(),
    ...registerHandCommands(),
    registerCommand(
      'playback.audition',
      () => {
        useAudioStore.getState().togglePreview()
      },
      { isEnabled: whenOpen, isChecked: () => useAudioStore.getState().previewNotes },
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

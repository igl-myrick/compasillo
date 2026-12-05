import { beforeEach, describe, expect, it } from 'vitest'
import { addNotes, changeVelocityBy, moveNotes } from '../model/commands/notes'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import type { NewNote, Project } from '../model/types'
import {
  canRedoEdit,
  canUndoEdit,
  copySelection,
  cutSelection,
  duplicateSelection,
  pasteClipboard,
  performEdit,
  redoEdit,
  tryEdit,
  undoEdit,
} from './editing'
import { useProjectStore } from './project-store'
import { useSelectionStore } from './selection-store'
import { useViewStore } from './view-store'

const note = (pitch: number, startTick = 0): NewNote => ({
  pitch,
  startTick,
  durationTicks: 480,
  velocity: 80,
  hand: null,
})

let base: Project
const trackId = (): string => useProjectStore.getState().project?.tracks[0]?.id ?? ''
const noteCount = (): number => useProjectStore.getState().project?.tracks[0]?.notes.length ?? -1
const selection = (): readonly string[] => useSelectionStore.getState().selection

beforeEach(() => {
  base = createProject({}, sequentialIds('t'))
  useProjectStore.getState().openProject(base)
  useViewStore.getState().resetForProject(base)
})

const addOne = (pitch = 60, startTick = 0): string => {
  const r = performEdit(
    addNotes,
    { trackId: trackId(), notes: [note(pitch, startTick)] },
    'created',
  )
  if (!r.ok) throw new Error('add refused')
  return r.createdIds[0] ?? ''
}

describe('performEdit', () => {
  it('adds, selects the created note and can be undone', () => {
    const id = addOne()
    expect(noteCount()).toBe(1)
    expect(selection()).toEqual([id])
    expect(canUndoEdit()).toBe(true)
  })

  it('undo restores the selection and redo reselects', () => {
    const id = addOne()
    undoEdit()
    expect(noteCount()).toBe(0)
    expect(selection()).toEqual([])
    expect(canRedoEdit()).toBe(true)
    redoEdit()
    expect(noteCount()).toBe(1)
    expect(selection()).toEqual([id])
  })

  it('a refused edit changes nothing and keeps the redo stack', () => {
    const a = addOne(60)
    const b = addOne(62)
    const c = addOne(64, 960)
    undoEdit()
    expect(canRedoEdit()).toBe(true)
    const state = useProjectStore.getState()

    const refused = performEdit(moveNotes, { noteIds: [a], deltaTick: 0, deltaPitch: 2 })
    expect(refused.ok).toBe(false)
    if (refused.ok || refused.reason !== 'overlap') throw new Error('expected overlap')
    expect(refused.noteIds).toEqual(expect.arrayContaining([a, b]))
    expect(refused.noteIds).not.toContain(c)

    const after = useProjectStore.getState()
    expect(after.project).toBe(state.project)
    expect(after.history).toBe(state.history)
    expect(canRedoEdit()).toBe(true)
  })

  it('keeps the selection by default and sets an explicit one', () => {
    const id = addOne()
    performEdit(moveNotes, { noteIds: [id], deltaTick: 0, deltaPitch: 1 })
    expect(selection()).toEqual([id])
    performEdit(moveNotes, { noteIds: [id], deltaTick: 0, deltaPitch: 1 }, [id, 'other'])
    expect(selection()).toEqual([id, 'other'])
  })
})

describe('tryEdit', () => {
  it('returns ok without changing the store', () => {
    const id = addOne()
    const state = useProjectStore.getState()
    const r = tryEdit(moveNotes, { noteIds: [id], deltaTick: 480, deltaPitch: 0 })
    expect(r.ok).toBe(true)
    const after = useProjectStore.getState()
    expect(after.project).toBe(state.project)
    expect(after.history).toBe(state.history)
  })
})

describe('selection and sessions', () => {
  it('selection changes are not history steps', () => {
    addOne()
    const history = useProjectStore.getState().history
    useSelectionStore.getState().setSelection(['a', 'b'])
    expect(useProjectStore.getState().history).toBe(history)
  })

  it('opening another project clears history and selection', () => {
    addOne()
    useProjectStore.getState().openProject(createProject({}, sequentialIds('u')))
    expect(canUndoEdit()).toBe(false)
    expect(selection()).toEqual([])
  })
})

describe('view store snap', () => {
  it('keeps the grid and snap across projects and gridSetting reflects snap', () => {
    const view = useViewStore.getState()
    view.setGrid('quarter')
    view.resetForProject(base)
    expect(useViewStore.getState().grid).toBe('quarter')
    expect(useViewStore.getState().gridSetting()).toBe('quarter')
    view.toggleSnap()
    expect(useViewStore.getState().gridSetting()).toBe('none')
    view.resetForProject(base)
    expect(useViewStore.getState().snap).toBe(false)
  })
})

describe('clipboard', () => {
  const starts = (): number[] =>
    (useProjectStore.getState().project?.tracks[0]?.notes ?? [])
      .map((n) => n.startTick)
      .sort((a, b) => a - b)
  const historyLength = (): number => useProjectStore.getState().history.past.length
  const addTwo = (): string[] => [addOne(60, 480), addOne(64, 720)]

  it('pastes at the insertion point and selects the copies', () => {
    const ids = addTwo()
    useSelectionStore.getState().setSelection(ids)
    copySelection()
    useSelectionStore.getState().setInsertion({ tick: 1920, pitch: 60 })
    expect(pasteClipboard().ok).toBe(true)
    expect(starts()).toEqual([480, 720, 1920, 2160])
    expect(selection()).toHaveLength(2)
    expect(selection().some((id) => ids.includes(id))).toBe(false)
  })

  it('pastes at tick 0 without an insertion point', () => {
    useSelectionStore.getState().setSelection(addTwo())
    copySelection()
    useSelectionStore.getState().setInsertion(null)
    expect(pasteClipboard().ok).toBe(true)
    expect(starts()).toEqual([0, 240, 480, 720])
  })

  it('refuses a paste onto the originals and changes nothing', () => {
    useSelectionStore.getState().setSelection(addTwo())
    copySelection()
    useSelectionStore.getState().setInsertion({ tick: 480, pitch: 60 })
    const before = useProjectStore.getState()
    const r = pasteClipboard()
    expect(r.ok).toBe(false)
    if (r.ok) throw new Error('expected refusal')
    expect(r.reason).toBe('overlap')
    const after = useProjectStore.getState()
    expect(after.project).toBe(before.project)
    expect(after.history).toBe(before.history)
  })

  it('cuts in one undo step and keeps the clipboard', () => {
    useSelectionStore.getState().setSelection(addTwo())
    const steps = historyLength()
    expect(cutSelection().ok).toBe(true)
    expect(noteCount()).toBe(0)
    expect(historyLength()).toBe(steps + 1)
    undoEdit()
    expect(noteCount()).toBe(2)
    useSelectionStore.getState().setInsertion({ tick: 4800, pitch: 60 })
    expect(pasteClipboard().ok).toBe(true)
    expect(noteCount()).toBe(4)
  })

  it('refuses a duplicate that would overlap and changes nothing', () => {
    const ids = [addOne(60, 480)]
    addOne(60, 960)
    useSelectionStore.getState().setSelection(ids)
    const before = useProjectStore.getState()
    const r = duplicateSelection()
    expect(r.ok).toBe(false)
    if (r.ok) throw new Error('expected refusal')
    expect(r.reason).toBe('overlap')
    const after = useProjectStore.getState()
    expect(after.project).toBe(before.project)
    expect(after.history).toBe(before.history)
  })

  it('duplicates after the selection and selects the copies', () => {
    const ids = [addOne(60, 480), addOne(64, 480)]
    useSelectionStore.getState().setSelection(ids)
    expect(duplicateSelection().ok).toBe(true)
    expect(starts()).toEqual([480, 480, 960, 960])
    expect(selection()).toHaveLength(2)
    expect(selection().some((id) => ids.includes(id))).toBe(false)
  })
})

describe('a velocity nudge at the limit', () => {
  it('adds no history step and leaves the project as it was', () => {
    const id = addOne()
    performEdit(changeVelocityBy, { noteIds: [id], delta: 100 })
    const before = useProjectStore.getState()
    const r = performEdit(changeVelocityBy, { noteIds: [id], delta: 1 })
    expect(r.ok).toBe(true)
    const after = useProjectStore.getState()
    expect(after.history.past).toHaveLength(before.history.past.length)
    expect(after.project).toBe(before.project)
  })
})

import { describe, expect, it } from 'vitest'
import { addNotes, deleteNotes } from './commands/notes'
import { ctx, note, notesOf, projectWith } from './commands/test-helpers'
import type { CommandResult } from './commands/types'
import {
  canRedo,
  canUndo,
  emptyHistory,
  record,
  redo,
  undo,
  type HistoryEntry,
  type Selection,
} from './history'

const entry = (result: CommandResult, before: Selection, after: Selection): HistoryEntry => {
  if (!result.ok) throw new Error('expected success')
  return {
    patches: result.patches,
    inversePatches: result.inversePatches,
    selectionBefore: before,
    selectionAfter: after,
  }
}

const add = (p = projectWith([])) =>
  addNotes(
    p,
    {
      trackId: 't1',
      notes: [{ pitch: 60, startTick: 0, durationTicks: 480, velocity: 80, hand: 'right' }],
    },
    ctx(),
  )

describe('history', () => {
  it('undoes and redoes a step, restoring the selection', () => {
    const original = projectWith([])
    const result = add(original)
    if (!result.ok) throw new Error('expected success')
    const h = record(emptyHistory(), entry(result, [], ['n1']))
    expect(canUndo(h)).toBe(true)

    const undone = undo(h, result.project)
    expect(undone?.project).toEqual(original)
    expect(undone?.selection).toEqual([])
    expect(undone && canRedo(undone.history)).toBe(true)

    const redone = undone && redo(undone.history, undone.project)
    expect(redone?.project).toEqual(result.project)
    expect(redone?.selection).toEqual(['n1'])
    expect(redone && canRedo(redone.history)).toBe(false)
  })

  it('recording after an undo clears the redo stack', () => {
    const result = add()
    if (!result.ok) throw new Error('expected success')
    const undone = undo(record(emptyHistory(), entry(result, [], ['n1'])), result.project)
    if (!undone) throw new Error('expected undo')
    const again = add(undone.project)
    const h = record(undone.history, entry(again, [], ['n1']))
    expect(h.future).toEqual([])
    expect(canRedo(h)).toBe(false)
  })

  it('ignores entries with no patches', () => {
    const h = emptyHistory()
    expect(
      record(h, { patches: [], inversePatches: [], selectionBefore: [], selectionAfter: [] }),
    ).toBe(h)
  })

  it('returns null with nothing to undo or redo', () => {
    const p = projectWith([])
    expect(undo(emptyHistory(), p)).toBeNull()
    expect(redo(emptyHistory(), p)).toBeNull()
  })

  it('restores a selection whose notes come back on undo', () => {
    const p = projectWith([note('a', 60, 0, 480), note('b', 62, 0, 480)])
    const result = deleteNotes(p, { noteIds: ['b'] }, ctx())
    if (!result.ok) throw new Error('expected success')
    const undone = undo(record(emptyHistory(), entry(result, ['a', 'b'], ['a'])), result.project)
    expect(undone?.selection).toEqual(['a', 'b'])
    expect(undone && notesOf(undone.project).map((n) => n.id)).toEqual(['a', 'b'])
  })

  it('drops restored selection IDs that no longer exist', () => {
    const p = projectWith([note('a', 60, 0, 480)])
    const result = deleteNotes(p, { noteIds: [] }, ctx())
    if (!result.ok) throw new Error('expected success')
    const h = record(emptyHistory(), {
      patches: [{ op: 'replace', path: ['title'], value: 'Renamed' }],
      inversePatches: [{ op: 'replace', path: ['title'], value: 'Untitled' }],
      selectionBefore: ['a', 'ghost'],
      selectionAfter: ['ghost'],
    })
    const renamed = { ...p, title: 'Renamed' }
    const undone = undo(h, renamed)
    expect(undone?.selection).toEqual(['a'])
    const redone = undone && redo(undone.history, undone.project)
    expect(redone?.selection).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { MAX_TICK } from '@shared/constants'
import {
  addNotes,
  changeVelocityBy,
  copyNotesBy,
  deleteNotes,
  moveNotes,
  resizeNotes,
  setVelocity,
} from './notes'
import { ctx, expectOk, expectRefused, note, notesOf, projectWith } from './test-helpers'

const fresh = (pitch: number, startTick: number, durationTicks: number) => ({
  pitch,
  startTick,
  durationTicks,
  velocity: 80,
  hand: 'right' as const,
})

describe('copyNotesBy', () => {
  it('adds moved copies that keep hand, length and velocity, and leaves the originals', () => {
    const originals = [
      { ...note('a', 60, 0, 480, 'left'), velocity: 33 },
      note('b', 64, 240, 120, 'right'),
    ]
    const p = projectWith(originals)
    const r = copyNotesBy(p, { noteIds: ['a', 'b'], deltaTick: 960, deltaPitch: 2 }, ctx())
    expect(notesOf(expectOk(p, r))).toEqual([
      ...originals,
      { ...note('n1', 62, 960, 480, 'left'), velocity: 33 },
      note('n2', 66, 1200, 120, 'right'),
    ])
    expect(r.ok && r.createdIds).toEqual(['n1', 'n2'])
  })

  it('refuses the whole copy when one would overlap its own original', () => {
    const p = projectWith([note('a', 60, 0, 480), note('b', 64, 0, 120)])
    const r = expectRefused(p, (q) =>
      copyNotesBy(q, { noteIds: ['a', 'b'], deltaTick: 240, deltaPitch: 0 }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'overlap', noteIds: ['a'] })
  })

  it('refuses copies off the keyboard, before the start, or of unknown notes', () => {
    const p = projectWith([note('a', 108, 0, 480)])
    const copy = (noteId: string, deltaTick: number, deltaPitch: number) =>
      expectRefused(p, (q) => copyNotesBy(q, { noteIds: [noteId], deltaTick, deltaPitch }, ctx()))
    expect(copy('a', 960, 1)).toMatchObject({ reason: 'out-of-range' })
    expect(copy('a', -960, 0)).toMatchObject({ reason: 'invalid' })
    expect(copy('nope', 960, 0)).toMatchObject({ reason: 'invalid' })
  })
})

describe('addNotes / deleteNotes', () => {
  it('adds with fresh IDs and deletes back to the original', () => {
    const p = projectWith([])
    const added = addNotes(
      p,
      { trackId: 't1', notes: [fresh(60, 0, 480), fresh(64, 0, 480)] },
      ctx(),
    )
    const afterAdd = expectOk(p, added)
    expect(added.ok && added.createdIds).toEqual(['n1', 'n2'])
    expect(notesOf(afterAdd).map((n) => n.id)).toEqual(['n1', 'n2'])

    const deleted = deleteNotes(afterAdd, { noteIds: ['n1', 'n2'] }, ctx())
    expect(expectOk(afterAdd, deleted)).toEqual(p)
  })

  it('checks overlap even when a note passed in still carries an id', () => {
    const p = projectWith([note('a', 60, 0, 480)])
    const copyOfA = notesOf(p)[0]
    if (!copyOfA) throw new Error('fixture')
    const r = expectRefused(p, (q) => addNotes(q, { trackId: 't1', notes: [copyOfA] }, ctx()))
    expect(r).toEqual({ ok: false, reason: 'overlap', noteIds: ['a'], newNoteIndexes: [0] })
  })

  it('stores only note fields when given a full note', () => {
    const p = projectWith([])
    const extra = { ...note('old', 60, 0, 480), finger: 3 }
    const out = expectOk(p, addNotes(p, { trackId: 't1', notes: [extra] }, ctx()))
    expect(notesOf(out)).toEqual([{ ...note('n1', 60, 0, 480) }])
  })

  it('refuses an unknown track', () => {
    const r = expectRefused(projectWith([]), (p) =>
      addNotes(p, { trackId: 'nope', notes: [fresh(60, 0, 480)] }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })

  it('refuses a note outside the layout', () => {
    const r = expectRefused(projectWith([]), (p) =>
      addNotes(p, { trackId: 't1', notes: [fresh(60, 0, 480), fresh(109, 0, 480)] }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'out-of-range', noteIds: [], newNoteIndexes: [1] })
  })

  it('refuses an overlap with an existing note', () => {
    const r = expectRefused(projectWith([note('a', 60, 0, 480)]), (p) =>
      addNotes(p, { trackId: 't1', notes: [fresh(60, 240, 480)] }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'overlap', noteIds: ['a'], newNoteIndexes: [0] })
  })

  it.each([
    ['a negative start', fresh(60, -1, 480)],
    ['a zero duration', fresh(60, 0, 0)],
    ['velocity 0', { ...fresh(60, 0, 480), velocity: 0 }],
    ['a fractional tick', fresh(60, 0.5, 480)],
  ])('refuses %s as invalid', (_name, n) => {
    const r = expectRefused(projectWith([]), (p) =>
      addNotes(p, { trackId: 't1', notes: [n] }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })

  it('refuses deleting an unknown note', () => {
    const r = expectRefused(projectWith([]), (p) => deleteNotes(p, { noteIds: ['x'] }, ctx()))
    expect(r).toMatchObject({ reason: 'invalid' })
  })

  it('treats an empty selection as a no-op', () => {
    const p = projectWith([note('a', 60, 0, 480)])
    const r = deleteNotes(p, { noteIds: [] }, ctx())
    expect(r).toMatchObject({ ok: true, patches: [], inversePatches: [] })
    expect(r.ok && r.project).toBe(p)
  })
})

describe('moveNotes', () => {
  it('moves by ticks and pitch', () => {
    const p = projectWith([note('a', 60, 0, 480), note('b', 62, 480, 480)])
    const out = expectOk(
      p,
      moveNotes(p, { noteIds: ['a', 'b'], deltaTick: 960, deltaPitch: 2 }, ctx()),
    )
    expect(notesOf(out)).toMatchObject([
      { id: 'a', pitch: 62, startTick: 960 },
      { id: 'b', pitch: 64, startTick: 1440 },
    ])
  })

  it('lets a note move onto where another moved note was', () => {
    const p = projectWith([note('a', 60, 0, 480), note('b', 60, 480, 480)])
    expectOk(p, moveNotes(p, { noteIds: ['a', 'b'], deltaTick: 480, deltaPitch: 0 }, ctx()))
  })

  it('refuses moving before tick 0', () => {
    const r = expectRefused(projectWith([note('a', 60, 0, 480)]), (p) =>
      moveNotes(p, { noteIds: ['a'], deltaTick: -1, deltaPitch: 0 }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })

  it('refuses moving past the layout edge', () => {
    const r = expectRefused(projectWith([note('a', 108, 0, 480)]), (p) =>
      moveNotes(p, { noteIds: ['a'], deltaTick: 0, deltaPitch: 1 }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'out-of-range', noteIds: ['a'], newNoteIndexes: [] })
  })

  it('refuses a group move as a whole when one note collides', () => {
    const p = projectWith([
      note('a', 60, 0, 480),
      note('b', 62, 0, 480),
      note('c', 64, 0, 480),
      note('wall', 64, 480, 480),
    ])
    const r = expectRefused(p, (q) =>
      moveNotes(q, { noteIds: ['a', 'b', 'c'], deltaTick: 240, deltaPitch: 0 }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'overlap', noteIds: ['wall', 'c'], newNoteIndexes: [] })
  })
})

describe('resizeNotes', () => {
  it('resizes the end', () => {
    const p = projectWith([note('a', 60, 0, 480)])
    const out = expectOk(p, resizeNotes(p, { noteIds: ['a'], edge: 'end', deltaTick: 240 }, ctx()))
    expect(notesOf(out)[0]).toMatchObject({ startTick: 0, durationTicks: 720 })
  })

  it('resizes the start, keeping the end', () => {
    const p = projectWith([note('a', 60, 480, 480)])
    const out = expectOk(
      p,
      resizeNotes(p, { noteIds: ['a'], edge: 'start', deltaTick: -240 }, ctx()),
    )
    expect(notesOf(out)[0]).toMatchObject({ startTick: 240, durationTicks: 720 })
  })

  it.each([
    ['end', -30],
    ['start', 30],
  ] as const)('refuses shrinking a 30-tick note to nothing at the %s', (edge, deltaTick) => {
    const r = expectRefused(projectWith([note('a', 60, 0, 30)]), (p) =>
      resizeNotes(p, { noteIds: ['a'], edge, deltaTick }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })

  it('refuses growing into a neighbor', () => {
    const r = expectRefused(projectWith([note('a', 60, 0, 480), note('b', 60, 480, 480)]), (p) =>
      resizeNotes(p, { noteIds: ['a'], edge: 'end', deltaTick: 1 }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'overlap', noteIds: ['b', 'a'], newNoteIndexes: [] })
  })
})

describe('setVelocity', () => {
  it('sets velocity', () => {
    const p = projectWith([note('a', 60, 0, 480)])
    const out = expectOk(p, setVelocity(p, { noteIds: ['a'], velocity: 100 }, ctx()))
    expect(notesOf(out)[0]?.velocity).toBe(100)
  })
  it.each([0, 128, 64.5])('refuses %s', (velocity) => {
    const r = expectRefused(projectWith([note('a', 60, 0, 480)]), (p) =>
      setVelocity(p, { noteIds: ['a'], velocity }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })
})

describe('changeVelocityBy', () => {
  it('adds the delta to each note, clamped to 1-127', () => {
    const hot = { ...note('a', 60, 0, 480), velocity: 120 }
    const soft = { ...note('b', 62, 0, 480), velocity: 50 }
    const p = projectWith([hot, soft])
    const out = expectOk(p, changeVelocityBy(p, { noteIds: ['a', 'b'], delta: 10 }, ctx()))
    expect(notesOf(out).map((n) => n.velocity)).toEqual([127, 60])
  })
  it('clamps at the low end too', () => {
    const p = projectWith([{ ...note('a', 60, 0, 480), velocity: 3 }])
    const out = expectOk(p, changeVelocityBy(p, { noteIds: ['a'], delta: -10 }, ctx()))
    expect(notesOf(out)[0]?.velocity).toBe(1)
  })
  it('makes no patches when every note is already at the limit', () => {
    const p = projectWith([{ ...note('a', 60, 0, 480), velocity: 127 }])
    const r = changeVelocityBy(p, { noteIds: ['a'], delta: 1 }, ctx())
    if (!r.ok) throw new Error('refused')
    expect(r.patches).toEqual([])
    expect(r.project).toBe(p)
  })
  it('leaves notes at the limit alone while others move', () => {
    const p = projectWith([
      { ...note('a', 60, 0, 480), velocity: 127 },
      { ...note('b', 62, 0, 480), velocity: 50 },
    ])
    const out = expectOk(p, changeVelocityBy(p, { noteIds: ['a', 'b'], delta: 1 }, ctx()))
    expect(notesOf(out).map((n) => n.velocity)).toEqual([127, 51])
  })
  it('refuses an unknown note ID', () => {
    const r = expectRefused(projectWith([note('a', 60, 0, 480)]), (p) =>
      changeVelocityBy(p, { noteIds: ['nope'], delta: 1 }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })
})

describe('the length cap', () => {
  it('refuses a move that ends a note past MAX_TICK', () => {
    const r = expectRefused(projectWith([note('a', 60, 0, 480)]), (p) =>
      moveNotes(p, { noteIds: ['a'], deltaTick: MAX_TICK - 479, deltaPitch: 0 }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })
  it('allows a note that ends exactly at MAX_TICK', () => {
    const p = projectWith([note('a', 60, 0, 480)])
    expectOk(p, moveNotes(p, { noteIds: ['a'], deltaTick: MAX_TICK - 480, deltaPitch: 0 }, ctx()))
  })
  it('refuses an unsafe integer that would not save', () => {
    const r = expectRefused(projectWith([note('a', 60, 0, 480)]), (p) =>
      moveNotes(p, { noteIds: ['a'], deltaTick: 2 ** 60, deltaPitch: 0 }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })
})

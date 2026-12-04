import { describe, expect, it } from 'vitest'
import { assignHand, splitByPitch } from './hands'
import { ctx, expectOk, expectRefused, note, notesOf, projectWith } from './test-helpers'

describe('assignHand', () => {
  it('sets the hand of the given notes only', () => {
    const p = projectWith([note('a', 60, 0, 480, 'right'), note('b', 62, 0, 480, 'right')])
    const out = expectOk(p, assignHand(p, { noteIds: ['a'], hand: null }, ctx()))
    expect(notesOf(out).map((n) => n.hand)).toEqual([null, 'right'])
  })
  it('refuses unknown notes', () => {
    const r = expectRefused(projectWith([]), (p) =>
      assignHand(p, { noteIds: ['x'], hand: 'left' }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })
})

describe('splitByPitch', () => {
  it('puts notes below the pitch in the left hand, the rest in the right', () => {
    const p = projectWith([note('a', 59, 0, 480), note('b', 60, 0, 480), note('c', 72, 0, 480)])
    const out = expectOk(p, splitByPitch(p, { noteIds: ['a', 'b', 'c'], pitch: 60 }, ctx()))
    expect(notesOf(out).map((n) => n.hand)).toEqual(['left', 'right', 'right'])
  })
})

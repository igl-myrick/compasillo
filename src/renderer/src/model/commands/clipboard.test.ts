import { describe, expect, it } from 'vitest'
import { copyNotes, pasteNotes } from './clipboard'
import { ctx, expectOk, expectRefused, note, notesOf, projectWith } from './test-helpers'

describe('copyNotes / pasteNotes', () => {
  const p = projectWith([
    note('a', 60, 480, 240, 'right'),
    note('b', 48, 960, 480, 'left'),
    note('c', 72, 3000, 240),
  ])

  it('copies offsets relative to the earliest selected start', () => {
    expect(copyNotes(p, ['b', 'a'])).toEqual([
      { offsetTick: 0, pitch: 60, durationTicks: 240, velocity: 80, hand: 'right' },
      { offsetTick: 480, pitch: 48, durationTicks: 480, velocity: 80, hand: 'left' },
    ])
  })

  it('pastes with fresh IDs at the target tick, pitches unchanged', () => {
    const result = pasteNotes(
      p,
      { trackId: 't1', clipboard: copyNotes(p, ['a', 'b']), atTick: 1920 },
      ctx(),
    )
    const out = expectOk(p, result)
    expect(result.ok && result.createdIds).toEqual(['n1', 'n2'])
    expect(notesOf(out).slice(3)).toEqual([
      { id: 'n1', pitch: 60, startTick: 1920, durationTicks: 240, velocity: 80, hand: 'right' },
      { id: 'n2', pitch: 48, startTick: 2400, durationTicks: 480, velocity: 80, hand: 'left' },
    ])
  })

  it('refuses pasting onto a held note', () => {
    const r = expectRefused(p, (q) =>
      pasteNotes(q, { trackId: 't1', clipboard: copyNotes(q, ['c']), atTick: 2900 }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'overlap', noteIds: ['c'], newNoteIndexes: [0] })
  })
})

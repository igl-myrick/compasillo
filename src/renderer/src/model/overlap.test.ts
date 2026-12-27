import { describe, expect, it } from 'vitest'
import { createProject } from './factory'
import { sequentialIds } from './ids'
import { overlapTrims, overlapsWith, repairOverlaps } from './overlap'
import type { Note, Project } from './types'

const n = (id: string, pitch: number, startTick: number, durationTicks: number): Note => ({
  id,
  pitch,
  startTick,
  durationTicks,
  velocity: 80,
  hand: null,
})

const withNotes = (notes: Note[]): Project => {
  const p = createProject({}, sequentialIds('t'))
  const track = p.tracks[0]
  if (!track) throw new Error('fixture')
  track.notes = notes
  return p
}

describe('overlapTrims', () => {
  it('gives new durations by index, and null when nothing would be left', () => {
    const notes = [n('a', 60, 0, 480), n('b', 62, 0, 480), n('c', 60, 240, 480)]
    expect([...overlapTrims(notes)]).toEqual([[0, 240]])
  })
  it('keeps only the longest of three notes that start together', () => {
    const notes = [n('a', 60, 0, 240), n('b', 60, 0, 480), n('c', 60, 0, 120)]
    expect(new Map([...overlapTrims(notes)].sort())).toEqual(
      new Map([
        [0, null],
        [2, null],
      ]),
    )
  })
})

describe('repairOverlaps', () => {
  it('trims the earlier note', () => {
    const { project, repairs } = repairOverlaps(
      withNotes([n('a', 60, 0, 480), n('b', 60, 240, 240)]),
    )
    expect(project.tracks[0]?.notes.find((x) => x.id === 'a')?.durationTicks).toBe(240)
    expect(repairs).toEqual([
      { trackId: 't1', noteId: 'a', kind: 'trimmed', oldDurationTicks: 480, newDurationTicks: 240 },
    ])
  })
  it('removes a note that would be left with no length', () => {
    const { project, repairs } = repairOverlaps(withNotes([n('a', 60, 0, 480), n('b', 60, 0, 240)]))
    expect(project.tracks[0]?.notes.map((x) => x.id)).toEqual(['a'])
    expect(repairs).toEqual([
      {
        trackId: 't1',
        noteId: 'b',
        kind: 'removed',
        oldDurationTicks: 240,
        newDurationTicks: null,
      },
    ])
  })
  it('trims a note covering three later notes to the first one', () => {
    const { project } = repairOverlaps(
      withNotes([
        n('long', 60, 0, 1920),
        n('x', 60, 480, 120),
        n('y', 60, 960, 120),
        n('z', 60, 1440, 120),
      ]),
    )
    expect(project.tracks[0]?.notes.find((x) => x.id === 'long')?.durationTicks).toBe(480)
    expect(overlapsWith([], project.tracks[0]?.notes ?? []).candidateIndexes).toEqual([])
  })
  it('repairs many notes quickly, keeping their order', () => {
    const notes = Array.from({ length: 20_000 }, (_, i) => n(`n${i}`, 60, i * 100, 150))
    const started = Date.now()
    const { project, repairs } = repairOverlaps(withNotes(notes))
    expect(Date.now() - started).toBeLessThan(1000)
    expect(repairs).toHaveLength(19_999)
    expect(project.tracks[0]?.notes.map((x) => x.id)).toEqual(notes.map((x) => x.id))
  })
  it('leaves the input untouched', () => {
    const input = withNotes([n('a', 60, 0, 480), n('b', 60, 240, 240)])
    repairOverlaps(input)
    expect(input.tracks[0]?.notes[0]?.durationTicks).toBe(480)
  })
  it('returns the same project when nothing overlaps', () => {
    const input = withNotes([n('a', 60, 0, 480)])
    expect(repairOverlaps(input)).toEqual({ project: input, repairs: [] })
  })
})

describe('overlapsWith', () => {
  it('reports the note a moved note lands on', () => {
    const existing = [n('a', 60, 0, 480), n('b', 62, 960, 480)]
    const moved = [n('a', 62, 1200, 480)]
    expect(overlapsWith(existing, moved)).toEqual({ noteIds: ['b'], candidateIndexes: [0] })
  })
  it('checks new notes against each other', () => {
    const fresh = [
      { pitch: 60, startTick: 0, durationTicks: 480, velocity: 80, hand: null },
      { pitch: 60, startTick: 240, durationTicks: 480, velocity: 80, hand: null },
    ]
    expect(overlapsWith([], fresh)).toEqual({ noteIds: [], candidateIndexes: [0, 1] })
  })
  it('reports nothing for touching notes', () => {
    const fresh = [{ pitch: 60, startTick: 480, durationTicks: 480, velocity: 80, hand: null }]
    expect(overlapsWith([n('a', 60, 0, 480)], fresh)).toEqual({ noteIds: [], candidateIndexes: [] })
  })
})

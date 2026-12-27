import { describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import type { Note, Project } from '../model/types'
import { glowAt, noteIndexOf } from './sounding'

const note = (id: string, startTick: number, durationTicks: number, pitch = 60): Note => ({
  id,
  pitch,
  startTick,
  durationTicks,
  velocity: 80,
  hand: null,
})
const withNotes = (notes: Note[]): Project => {
  const base = createProject({}, sequentialIds('p'))
  return { ...base, tracks: base.tracks.map((t) => ({ ...t, notes })) }
}
const ids = (notes: readonly Note[]): string[] => notes.map((n) => n.id).sort()

describe('noteIndexOf', () => {
  it('finds a long note that starts well before the range', () => {
    const index = noteIndexOf(
      withNotes([
        note('long', 0, 10_000),
        note('short', 100, 100),
        note('in', 5000, 100),
        note('after', 6000, 100),
      ]),
    )
    expect(ids(index.visible(5000, 6000))).toEqual(['in', 'long'])
  })

  it('a note sounds from its start up to its end', () => {
    const index = noteIndexOf(withNotes([note('a', 0, 480), note('b', 480, 480)]))
    expect(ids(index.soundingAt(0))).toEqual(['a'])
    expect(ids(index.soundingAt(479.9))).toEqual(['a'])
    expect(ids(index.soundingAt(480))).toEqual(['b'])
    expect(index.soundingAt(960)).toEqual([])
    expect(index.soundingAt(-1)).toEqual([])
  })

  it('puts black keys last, to be drawn on top', () => {
    const index = noteIndexOf(withNotes([note('black', 0, 480, 61), note('white', 10, 480, 60)]))
    expect(index.visible(0, 100).map((n) => n.id)).toEqual(['white', 'black'])
  })

  it('is kept for the same project', () => {
    const project = withNotes([note('a', 0, 480)])
    expect(noteIndexOf(project)).toBe(noteIndexOf(project))
  })

  it('matches a plain filter over many notes', () => {
    let seed = 42
    const random = (max: number): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
      return seed % max
    }
    const notes = Array.from({ length: 500 }, (_, i) =>
      note(`n${String(i)}`, random(20_000), 1 + random(random(10) === 0 ? 8000 : 500), random(128)),
    )
    const index = noteIndexOf(withNotes(notes))
    for (let from = -500; from < 30_000; from += 333) {
      const to = from + 1500
      expect(ids(index.visible(from, to))).toEqual(
        ids(notes.filter((n) => n.startTick < to && n.startTick + n.durationTicks > from)),
      )
      expect(ids(index.soundingAt(from))).toEqual(
        ids(notes.filter((n) => n.startTick <= from && n.startTick + n.durationTicks > from)),
      )
    }
  })
})

describe('glowAt', () => {
  // 960 ticks a second; one second long.
  const tempos = [{ tick: 0, bpm: 120 }]
  const long = note('a', 960, 960)
  const at = (seconds: number, n = long): number => glowAt(n, 960 + seconds * 960, tempos)

  it('fades in over 40 ms from the strike', () => {
    expect(at(0)).toBe(0)
    expect(at(0.02)).toBeCloseTo(0.5, 6)
    expect(at(0.04)).toBeCloseTo(1, 6)
  })

  it('then settles over 150 ms', () => {
    expect(at(0.115)).toBeGreaterThan(0.6)
    expect(at(0.115)).toBeLessThan(1)
    expect(at(0.19)).toBeCloseTo(0.6, 6)
    expect(at(0.5)).toBeCloseTo(0.6, 6)
  })

  it('fades out over 250 ms after the note ends', () => {
    expect(at(1)).toBeCloseTo(0.6, 6)
    expect(at(1.125)).toBeCloseTo(0.3, 6)
    expect(at(1.25)).toBeCloseTo(0, 6)
    expect(at(2)).toBe(0)
  })

  it('is dark before the note', () => {
    expect(at(-0.01)).toBe(0)
  })

  it('fades from where it was when the note ends before settling', () => {
    const short = note('s', 960, 96)
    const end = at(0.1, short)
    expect(end).toBeGreaterThan(0.6)
    expect(at(0.1001, short)).toBeCloseTo(end, 2)
    expect(at(0.35, short)).toBeCloseTo(0, 6)
  })

  it('still glows brightly for a note shorter than the fade-in', () => {
    const grace = note('g', 960, 24)
    expect(at(0.04, grace)).toBeGreaterThan(0.75)
    expect(at(0.275, grace)).toBeCloseTo(0, 6)
  })

  it('keeps its timing in seconds across a tempo change', () => {
    const slowing = [
      { tick: 0, bpm: 120 },
      { tick: 1920, bpm: 60 },
    ]
    // 125 ms after the end is 60 ticks at the new tempo.
    expect(glowAt(long, 1980, slowing)).toBeCloseTo(0.3, 6)
  })
})

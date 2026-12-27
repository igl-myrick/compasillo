import { describe, expect, it } from 'vitest'
import { overlapTrims } from '../model/overlap'
import { foldPedal } from './fold-pedal'
import type { Song, SongNote } from './read-song'

const n = (pitch: number, startTick: number, endTick: number, part = 0): SongNote => ({
  part,
  pitch,
  velocity: 80,
  startTick,
  endTick,
})

const song = (
  notes: SongNote[],
  pedal: [tick: number, down: boolean, channel?: number][],
  lastTick = 1920,
): Song => ({
  format: 1,
  ppq: 480,
  parts: [
    { name: '', channel: 0 },
    { name: '', channel: 1 },
  ],
  notes,
  pedal: pedal.map(([tick, down, channel = 0]) => ({ tick, down, channel })),
  tempos: [],
  meters: [],
  keys: [],
  lastTick,
  drumNotes: 0,
})

const ends = (s: Song): number[] => foldPedal(s).notes.map((x) => x.endTick)

describe('foldPedal', () => {
  it('extends a note to the release', () => {
    const s = song([n(60, 0, 240)], [[0, true], [960, false]]) // prettier-ignore
    expect(foldPedal(s)).toEqual({ notes: [n(60, 0, 960)], extended: 1 })
  })

  it('stops at the next start of the same pitch', () => {
    const s = song([n(60, 0, 240), n(60, 480, 600), n(64, 480, 600)], [[0, true], [960, false]]) // prettier-ignore
    expect(ends(s)).toEqual([480, 960, 960])
  })

  it('stops at the next start of the same pitch in another part', () => {
    const s = song([n(60, 0, 240), n(60, 480, 600, 1)], [[0, true], [960, false]]) // prettier-ignore
    expect(ends(s)).toEqual([480, 600])
  })

  it('leaves a note ending exactly at the release', () => {
    const s = song([n(60, 0, 960)], [[0, true], [960, false]]) // prettier-ignore
    expect(foldPedal(s)).toEqual({ notes: s.notes, extended: 0 })
  })

  it('leaves other channels alone', () => {
    const s = song([n(60, 0, 240)], [[0, true, 1], [960, false, 1]]) // prettier-ignore
    expect(ends(s)).toEqual([240])
  })

  it('holds a pedal that is never released to the last event', () => {
    expect(ends(song([n(60, 0, 240)], [[0, true]]))).toEqual([1920])
  })

  it('ignores repeated pedal-down events', () => {
    const s = song([n(60, 0, 240)], [[0, true], [480, true], [960, false]]) // prettier-ignore
    expect(ends(s)).toEqual([960])
  })

  it('keeps the end of a note that already overlaps the next', () => {
    const s = song([n(60, 0, 600), n(60, 480, 700)], [[0, true], [960, false]]) // prettier-ignore
    expect(foldPedal(s)).toMatchObject({ notes: [{ endTick: 600 }, { endTick: 960 }], extended: 1 })
  })

  it('leaves its input alone', () => {
    const s = song([n(60, 0, 240)], [[0, true]])
    foldPedal(s)
    expect(s.notes[0]?.endTick).toBe(240)
  })

  it('folds and trims 50,000 overlapping notes in under 2 s', () => {
    const notes = Array.from({ length: 50_000 }, (_, i) => {
      const start = Math.floor(i / 88) * 120
      return n(21 + (i % 88), start, start + 200)
    })
    const pedal = Array.from({ length: 20_000 }, (_, i): [number, boolean] => [i * 4, i % 2 === 0])
    const started = performance.now()
    const folded = foldPedal(song(notes, pedal, 100_000)).notes
    const trims = overlapTrims(
      folded.map((x) => ({
        pitch: x.pitch,
        startTick: x.startTick,
        durationTicks: x.endTick - x.startTick,
      })),
    )
    expect(performance.now() - started).toBeLessThan(2000)
    expect(trims.size).toBe(50_000 - 88)
  })
})

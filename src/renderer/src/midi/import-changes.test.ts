import { describe, expect, it } from 'vitest'
import { MAX_TICK } from '@shared/constants'
import { importKeys, importMeters, importTempos, tempoRescale } from './import-changes'

const t = (tick: number, bpm: number) => ({ tick, bpm })
const m = (tick: number, numerator: number, denominator: number) => ({
  tick,
  numerator,
  denominator,
})

describe('tempoRescale', () => {
  it.each([
    [480, { from: 480, to: 240, factor: 0.5 }],
    [1000, { from: 1000, to: 250, factor: 0.25 }],
    [8, { from: 8, to: 16, factor: 2 }],
    [12_000, { from: 12_000, to: 750, factor: 1 / 16 }],
    [400, null],
    [10, null],
  ])('%s BPM throughout', (bpm, expected) => {
    expect(tempoRescale([t(0, bpm)], 9600)).toEqual(expected)
  })

  it('ignores a brief spike', () => {
    expect(tempoRescale([t(0, 120), t(960, 480), t(1440, 120)], 9600)).toBeNull()
  })

  it('goes by the tempo in force longest, adding up its stretches', () => {
    expect(tempoRescale([t(0, 480), t(9000, 120)], 9600)?.factor).toBe(0.5)
    expect(tempoRescale([t(0, 480), t(400, 120), t(1000, 480)], 1300)?.factor).toBe(0.5)
  })

  it('counts the time before the first tempo as 120', () => {
    expect(tempoRescale([], 9600)).toBeNull()
    expect(tempoRescale([t(5000, 480)], 9600)).toBeNull()
  })

  it('gives a tie to the earlier tempo', () => {
    expect(tempoRescale([t(0, 480), t(480, 120)], 960)?.factor).toBe(0.5)
  })
})

describe('importTempos', () => {
  it('starts at 120 when the file doesn’t say', () => {
    expect(importTempos([]).changes).toEqual([t(0, 120)])
    expect(importTempos([t(960, 90)]).changes).toEqual([t(0, 120), t(960, 90)])
  })

  it('moves tempos outside the range to the nearest limit', () => {
    expect(importTempos([t(0, 120), t(1920, 480), t(3840, 6)])).toEqual({
      changes: [t(0, 120), t(1920, 400), t(3840, 10)],
      clamped: [
        { tick: 1920, from: 480, to: 400 },
        { tick: 3840, from: 6, to: 10 },
      ],
    })
  })

  it('leaves the limits alone', () => {
    expect(importTempos([t(0, 400), t(480, 10)]).clamped).toEqual([])
  })

  it('rounds to two decimals and keeps a mid-measure tick', () => {
    expect(importTempos([t(0, 97.3499), t(700, 90)]).changes).toEqual([t(0, 97.35), t(700, 90)])
  })

  it('lists both of two clamps that become one change', () => {
    const { changes, clamped } = importTempos([t(0, 480), t(960, 500)])
    expect(changes).toEqual([t(0, 400)])
    expect(clamped).toHaveLength(2)
  })

  it('lets the later of two at one tick win', () => {
    expect(importTempos([t(0, 480), t(0, 100)])).toEqual({ changes: [t(0, 100)], clamped: [] })
  })

  it('drops changes past the length cap', () => {
    expect(importTempos([t(MAX_TICK + 1, 90)]).changes).toEqual([t(0, 120)])
  })
})

describe('importMeters', () => {
  it.each([
    ['3/1', m(0, 3, 1), m(0, 6, 2), '6/2'],
    ['6/32', m(0, 6, 32), m(0, 3, 16), '3/16'],
    ['3/32', m(0, 3, 32), m(0, 3, 16), '3/16'],
    ['5/64', m(0, 5, 64), m(0, 5, 16), '5/16'],
  ])('converts %s', (from, meter, change, to) => {
    expect(importMeters([meter])).toEqual({
      changes: [change],
      converted: [{ tick: 0, from, to }],
      moved: 0,
    })
  })

  it('splits a numerator over 31 into equal groups', () => {
    expect(importMeters([m(0, 33, 8)])).toEqual({
      changes: [{ ...m(0, 33, 8), groups: [17, 16] }],
      converted: [],
      moved: 0,
    })
  })

  it('skips a meter that can’t be written, keeping the one before', () => {
    expect(importMeters([m(0, 3, 4), m(1440, 255, 8), m(1440 * 2, 3, 128)])).toEqual({
      changes: [m(0, 3, 4)],
      converted: [
        { tick: 1440, from: '255/8', to: null },
        { tick: 2880, from: '3/128', to: null },
      ],
      moved: 0,
    })
  })

  it('keeps 4/4 when the first meter is skipped', () => {
    expect(importMeters([m(0, 255, 8)])).toEqual({
      changes: [m(0, 4, 4)],
      converted: [{ tick: 0, from: '255/8', to: null }],
      moved: 0,
    })
  })

  it('ignores meters that mean nothing', () => {
    expect(importMeters([m(0, 0, 4), m(1920, 3, -2147483648)])).toEqual({
      changes: [m(0, 4, 4)],
      converted: [],
      moved: 0,
    })
  })

  it('moves a change to the next measure start', () => {
    expect(importMeters([m(1000, 3, 4)])).toEqual({
      changes: [m(0, 4, 4), m(1920, 3, 4)],
      converted: [],
      moved: 1,
    })
  })

  it('lets the later of two changes moved to one start win, and counts only that one', () => {
    expect(importMeters([m(1000, 3, 4), m(1500, 5, 4)])).toMatchObject({
      changes: [m(0, 4, 4), m(1920, 5, 4)],
      moved: 1,
    })
  })

  it('drops repeats without a mention, even in mid-measure', () => {
    expect(importMeters([m(0, 4, 4), m(1000, 4, 4), m(3840, 4, 4)])).toEqual({
      changes: [m(0, 4, 4)],
      converted: [],
      moved: 0,
    })
  })

  it('divides denominators by the tempo factor, and names the file’s own meter', () => {
    expect(importMeters([m(0, 4, 4)], 0.5)).toMatchObject({
      changes: [m(0, 4, 8)],
      converted: [{ tick: 0, from: '4/4', to: '4/8' }],
    })
    expect(importMeters([], 2).changes).toEqual([m(0, 4, 2)])
    expect(importMeters([m(0, 4, 4)], 16).changes).toEqual([{ ...m(0, 32, 2), groups: [16, 16] }])
  })

  it('drops a change past the length cap, before or after moving', () => {
    expect(importMeters([m(MAX_TICK - 1, 3, 4), m(MAX_TICK + 5, 3, 4)])).toEqual({
      changes: [m(0, 4, 4)],
      converted: [],
      moved: 0,
    })
  })
})

describe('importKeys', () => {
  const fourFour = [{ tick: 0, numerator: 4, denominator: 4 as const }]
  const k = (tick: number, accidentals: number, mode: 'major' | 'minor' = 'major') => ({
    tick,
    accidentals,
    mode,
  })

  it('names keys from their accidentals', () => {
    expect(importKeys([k(0, -3)], fourFour).changes).toEqual([
      { tick: 0, tonic: 'Eb', mode: 'major' },
    ])
    expect(importKeys([k(0, 0, 'minor')], fourFour).changes).toEqual([
      { tick: 0, tonic: 'A', mode: 'minor' },
    ])
  })

  it('starts in C major, and moves a key to the next measure start', () => {
    expect(importKeys([k(1000, 1)], fourFour)).toEqual({
      changes: [
        { tick: 0, tonic: 'C', mode: 'major' },
        { tick: 1920, tonic: 'G', mode: 'major' },
      ],
      moved: 1,
    })
  })

  it('drops repeats', () => {
    expect(importKeys([k(0, 1), k(1000, 1)], fourFour)).toEqual({
      changes: [{ tick: 0, tonic: 'G', mode: 'major' }],
      moved: 0,
    })
  })
})

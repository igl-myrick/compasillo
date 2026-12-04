import { describe, expect, it } from 'vitest'
import { MAX_TICK } from '@shared/constants'
import type { KeyChange, MeterChange, Project } from '../types'
import {
  addKeyChange,
  addMeterChange,
  addTempoChange,
  changeKeyChange,
  changeMeterChange,
  changeTempoChange,
  removeKeyChange,
  removeMeterChange,
  removeTempoChange,
} from './markers'
import { ctx, expectOk, expectRefused, note, notesOf, projectWith } from './test-helpers'

const withMarkers = (meters: MeterChange[], keys: KeyChange[] = []): Project => {
  const p = projectWith([note('a', 60, 1000, 480), note('b', 64, 5000, 480)])
  p.meterChanges = meters
  p.keyChanges = [{ tick: 0, tonic: 'C', mode: 'major' }, ...keys]
  return p
}
const meter = (tick: number, numerator: number, denominator: 2 | 4 | 8 | 16): MeterChange => ({
  tick,
  numerator,
  denominator,
})
const key = (tick: number, tonic: string): KeyChange => ({ tick, tonic, mode: 'major' })

describe('tempo changes', () => {
  it('adds at any tick, rounding the BPM', () => {
    const p = withMarkers([meter(0, 4, 4)])
    const out = expectOk(p, addTempoChange(p, { tick: 1000, bpm: 90.456 }, ctx()))
    expect(out.tempoChanges).toEqual([
      { tick: 0, bpm: 120 },
      { tick: 1000, bpm: 90.46 },
    ])
  })
  it('changes and removes', () => {
    const p = withMarkers([meter(0, 4, 4)])
    p.tempoChanges.push({ tick: 960, bpm: 80 })
    const changed = expectOk(p, changeTempoChange(p, { tick: 960, bpm: 100 }, ctx()))
    expect(changed.tempoChanges[1]).toEqual({ tick: 960, bpm: 100 })
    const removed = expectOk(p, removeTempoChange(p, { tick: 960 }, ctx()))
    expect(removed.tempoChanges).toEqual([{ tick: 0, bpm: 120 }])
  })
  it.each<[string, (p: Project) => ReturnType<typeof addTempoChange>]>([
    ['a BPM below 10', (p) => addTempoChange(p, { tick: 960, bpm: 9.99 }, ctx())],
    ['a BPM above 400', (p) => changeTempoChange(p, { tick: 0, bpm: 400.01 }, ctx())],
    ['an occupied tick', (p) => addTempoChange(p, { tick: 0, bpm: 90 }, ctx())],
    ['a negative tick', (p) => addTempoChange(p, { tick: -1, bpm: 90 }, ctx())],
    ['removing tick 0', (p) => removeTempoChange(p, { tick: 0 }, ctx())],
    ['changing a missing marker', (p) => changeTempoChange(p, { tick: 5, bpm: 90 }, ctx())],
  ])('refuses %s', (_name, run) => {
    expect(expectRefused(withMarkers([meter(0, 4, 4)]), run)).toMatchObject({ reason: 'invalid' })
  })
})

describe('meter changes', () => {
  it('re-bars later markers; notes keep their ticks (D11)', () => {
    const p = withMarkers([meter(0, 4, 4), meter(3840, 3, 4)], [key(5280, 'D')])
    const out = expectOk(
      p,
      changeMeterChange(p, { tick: 0, meter: { numerator: 3, denominator: 4 } }, ctx()),
    )
    expect(out.meterChanges).toEqual([meter(0, 3, 4), meter(4320, 3, 4)])
    expect(out.keyChanges).toEqual([key(0, 'C'), key(5760, 'D')])
    expect(notesOf(out)).toEqual(notesOf(p))
  })

  it('moves a marker left off a measure start when there is no collision', () => {
    const p = withMarkers([meter(0, 4, 4), meter(1920, 3, 4), meter(3360, 4, 4)])
    const out = expectOk(p, removeMeterChange(p, { tick: 1920 }, ctx()))
    expect(out.meterChanges).toEqual([meter(0, 4, 4), meter(3840, 4, 4)])
  })

  it('refuses a re-bar that lands a key change on another', () => {
    const p = withMarkers([meter(0, 4, 4), meter(1920, 2, 4)], [key(2880, 'G'), key(3840, 'D')])
    const r = expectRefused(p, (q) =>
      changeMeterChange(q, { tick: 1920, meter: { numerator: 4, denominator: 4 } }, ctx()),
    )
    expect(r).toEqual({
      ok: false,
      reason: 'marker-collision',
      markers: [{ type: 'key', fromTick: 2880, toTick: 3840 }],
    })
  })

  it('refuses a re-bar that moves two markers onto the same tick', () => {
    const p = withMarkers([meter(0, 4, 4), meter(1920, 1, 4)], [key(2400, 'G'), key(2880, 'D')])
    const r = expectRefused(p, (q) =>
      changeMeterChange(q, { tick: 1920, meter: { numerator: 4, denominator: 4 } }, ctx()),
    )
    expect(r).toEqual({
      ok: false,
      reason: 'marker-collision',
      markers: [
        { type: 'key', fromTick: 2400, toTick: 3840 },
        { type: 'key', fromTick: 2880, toTick: 3840 },
      ],
    })
  })

  it('refuses a re-bar that lands a meter change on another', () => {
    // 7/4 from 0 moves the 1/4 marker to 3360; the 4/4 marker at 2400 then lands there too.
    const p = withMarkers([meter(0, 4, 4), meter(1920, 1, 4), meter(2400, 4, 4)])
    const r = expectRefused(p, (q) =>
      changeMeterChange(q, { tick: 0, meter: { numerator: 7, denominator: 4 } }, ctx()),
    )
    expect(r).toEqual({
      ok: false,
      reason: 'marker-collision',
      markers: [
        { type: 'meter', fromTick: 1920, toTick: 3360 },
        { type: 'meter', fromTick: 2400, toTick: 3360 },
      ],
    })
  })

  it('reports the meter change that moved, not the one it landed on', () => {
    // 3/4 from 0 moves the 2/4 marker from 1920 to 2880, where the 4/4 marker stays.
    const p = withMarkers([meter(0, 4, 4), meter(1920, 2, 4), meter(2880, 4, 4)])
    const r = expectRefused(p, (q) =>
      changeMeterChange(q, { tick: 0, meter: { numerator: 3, denominator: 4 } }, ctx()),
    )
    expect(r).toEqual({
      ok: false,
      reason: 'marker-collision',
      markers: [{ type: 'meter', fromTick: 1920, toTick: 2880 }],
    })
  })

  it('adds a meter change at a measure start', () => {
    const p = withMarkers([meter(0, 4, 4)])
    const out = expectOk(
      p,
      addMeterChange(
        p,
        { tick: 3840, meter: { numerator: 8, denominator: 8, groups: [3, 3, 2] } },
        ctx(),
      ),
    )
    expect(out.meterChanges[1]).toEqual({
      tick: 3840,
      numerator: 8,
      denominator: 8,
      groups: [3, 3, 2],
    })
  })

  it('refuses a meter change off a measure start', () => {
    const r = expectRefused(withMarkers([meter(0, 4, 4)]), (p) =>
      addMeterChange(p, { tick: 1000, meter: { numerator: 3, denominator: 4 } }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'not-measure-start', tick: 1000 })
  })

  it.each<[string, (p: Project) => ReturnType<typeof addMeterChange>]>([
    ['removing tick 0', (p) => removeMeterChange(p, { tick: 0 }, ctx())],
    [
      'an invalid meter',
      (p) => addMeterChange(p, { tick: 1920, meter: { numerator: 32, denominator: 4 } }, ctx()),
    ],
    [
      'an occupied tick',
      (p) => addMeterChange(p, { tick: 0, meter: { numerator: 3, denominator: 4 } }, ctx()),
    ],
    [
      'changing a missing marker',
      (p) => changeMeterChange(p, { tick: 1920, meter: { numerator: 3, denominator: 4 } }, ctx()),
    ],
  ])('refuses %s', (_name, run) => {
    expect(expectRefused(withMarkers([meter(0, 4, 4)]), run)).toMatchObject({ reason: 'invalid' })
  })
})

describe('key changes', () => {
  it('adds, changes and removes at measure starts', () => {
    const p = withMarkers([meter(0, 4, 4)])
    const added = expectOk(
      p,
      addKeyChange(p, { tick: 1920, key: { tonic: 'Bb', mode: 'major' } }, ctx()),
    )
    expect(added.keyChanges).toEqual([key(0, 'C'), key(1920, 'Bb')])
    const changed = expectOk(
      added,
      changeKeyChange(added, { tick: 0, key: { tonic: 'E', mode: 'minor' } }, ctx()),
    )
    expect(changed.keyChanges[0]).toEqual({ tick: 0, tonic: 'E', mode: 'minor' })
    const removed = expectOk(added, removeKeyChange(added, { tick: 1920 }, ctx()))
    expect(removed.keyChanges).toEqual([key(0, 'C')])
  })
  it('refuses a key change off a measure start', () => {
    const r = expectRefused(withMarkers([meter(0, 4, 4)]), (p) =>
      addKeyChange(p, { tick: 100, key: { tonic: 'G', mode: 'major' } }, ctx()),
    )
    expect(r).toEqual({ ok: false, reason: 'not-measure-start', tick: 100 })
  })
  it.each<[string, (p: Project) => ReturnType<typeof addKeyChange>]>([
    ['removing tick 0', (p) => removeKeyChange(p, { tick: 0 }, ctx())],
    [
      'an unknown tonic',
      (p) => addKeyChange(p, { tick: 1920, key: { tonic: 'D#', mode: 'major' } }, ctx()),
    ],
  ])('refuses %s', (_name, run) => {
    expect(expectRefused(withMarkers([meter(0, 4, 4)]), run)).toMatchObject({ reason: 'invalid' })
  })
})

describe('the length cap', () => {
  it.each<[string, (p: Project) => ReturnType<typeof addTempoChange>]>([
    ['a tempo change', (p) => addTempoChange(p, { tick: MAX_TICK + 1, bpm: 90 }, ctx())],
    [
      'a key change',
      (p) => addKeyChange(p, { tick: 2 ** 60, key: { tonic: 'G', mode: 'major' } }, ctx()),
    ],
  ])('refuses %s past MAX_TICK', (_name, run) => {
    expect(expectRefused(withMarkers([meter(0, 4, 4)]), run)).toMatchObject({ reason: 'invalid' })
  })
})

describe('re-barring near the length cap', () => {
  // 268435200 is the last 4/4 measure start before MAX_TICK. Under 3/4 the next
  // measure start is 268436160, past the cap.
  const lastStart = 268435200
  it.each<[string, Project]>([
    ['a key change', withMarkers([meter(0, 4, 4)], [key(lastStart, 'G')])],
    ['a meter change', withMarkers([meter(0, 4, 4), meter(lastStart, 2, 4)])],
  ])('refuses a re-bar that would move %s past MAX_TICK', (_name, p) => {
    expect(lastStart).toBeLessThanOrEqual(MAX_TICK)
    const r = expectRefused(p, (q) =>
      changeMeterChange(q, { tick: 0, meter: { numerator: 3, denominator: 4 } }, ctx()),
    )
    expect(r).toMatchObject({ reason: 'invalid' })
  })
})

import { describe, expect, it } from 'vitest'
import type { Meter, MeterChange } from '../types'
import {
  beatLengthsTicks,
  isCompound,
  isMeasureStart,
  measureLengthTicks,
  measureStartsInRange,
  nextMeasureStartAtOrAfter,
  positionAt,
  tempoInBeatUnits,
  tickOfMeasure,
  unitTicks,
} from './meter'

const m = (numerator: number, denominator: 2 | 4 | 8 | 16, groups?: number[]): Meter =>
  groups ? { numerator, denominator, groups } : { numerator, denominator }

describe('unitTicks', () => {
  it('maps denominators to ticks', () => {
    expect([2, 4, 8, 16].map((d) => unitTicks(d as 2 | 4 | 8 | 16))).toEqual([960, 480, 240, 120])
  })
})

describe('beatLengthsTicks', () => {
  it.each<[string, Meter, number[]]>([
    ['4/4', m(4, 4), [480, 480, 480, 480]],
    ['6/8', m(6, 8), [720, 720]],
    ['3+3+2/8', m(8, 8, [3, 3, 2]), [720, 720, 480]],
    ['3+3+5/4', m(11, 4, [3, 3, 5]), [1440, 1440, 2400]],
    ['7/8', m(7, 8), [240, 240, 240, 240, 240, 240, 240]],
    ['3/8', m(3, 8), [240, 240, 240]],
    ['12/16', m(12, 16), [360, 360, 360, 360]],
    ['2/2', m(2, 2), [960, 960]],
  ])('%s', (_name, meter, expected) => {
    expect(beatLengthsTicks(meter)).toEqual(expected)
  })
})

describe('isCompound', () => {
  it('needs a multiple of 3 above 3 over /8 or /16, without groups', () => {
    expect(isCompound(m(6, 8))).toBe(true)
    expect(isCompound(m(12, 16))).toBe(true)
    expect(isCompound(m(3, 8))).toBe(false)
    expect(isCompound(m(6, 4))).toBe(false)
    expect(isCompound(m(6, 8, [3, 3]))).toBe(false)
  })
})

describe('measureLengthTicks', () => {
  it('5/8 is 1200', () => {
    expect(measureLengthTicks(m(5, 8))).toBe(1200)
  })
  it('12+11+10/8 is 7920', () => {
    expect(measureLengthTicks(m(33, 8, [12, 11, 10]))).toBe(7920)
  })
})

describe('with a meter change', () => {
  const meters: MeterChange[] = [
    { tick: 0, numerator: 4, denominator: 4 },
    { tick: 3840, numerator: 3, denominator: 4 },
  ]
  it('lists measure starts in a range', () => {
    expect(measureStartsInRange(meters, 0, 6000)).toEqual([0, 1920, 3840, 5280])
  })
  it('excludes the range end and includes its start', () => {
    expect(measureStartsInRange(meters, 1920, 5280)).toEqual([1920, 3840])
  })
  it('gives the position of a tick', () => {
    expect(positionAt(meters, 4000)).toEqual({
      measure: 3,
      beat: 1,
      tickInBeat: 160,
      measureStartTick: 3840,
    })
  })
  it('finds the next measure start', () => {
    expect(nextMeasureStartAtOrAfter(meters, 3841)).toBe(5280)
    expect(nextMeasureStartAtOrAfter(meters, 3840)).toBe(3840)
  })
  it('tells measure starts apart', () => {
    expect(isMeasureStart(meters, 5280)).toBe(true)
    expect(isMeasureStart(meters, 5281)).toBe(false)
  })
  it('throws for a negative tick', () => {
    expect(() => positionAt(meters, -1)).toThrow(RangeError)
  })
})

describe('positionAt with groups', () => {
  it('counts beats by group', () => {
    const meters: MeterChange[] = [{ tick: 0, numerator: 8, denominator: 8, groups: [3, 3, 2] }]
    expect(positionAt(meters, 1920 + 1500)).toEqual({
      measure: 2,
      beat: 3,
      tickInBeat: 60,
      measureStartTick: 1920,
    })
  })
})

describe('tempoInBeatUnits', () => {
  it.each<[number, Meter, { unitTicks: number; perMinute: number }]>([
    [90, m(6, 8), { unitTicks: 720, perMinute: 60 }],
    [120, m(8, 8, [3, 3, 2]), { unitTicks: 240, perMinute: 240 }],
    [120, m(4, 4), { unitTicks: 480, perMinute: 120 }],
    [120, m(10, 8, [5, 5]), { unitTicks: 240, perMinute: 240 }],
    [120, m(6, 4, [3, 3]), { unitTicks: 1440, perMinute: 40 }],
  ])('%s BPM in %j', (bpm, meter, expected) => {
    expect(tempoInBeatUnits(bpm, meter)).toEqual(expected)
  })
})

describe('performance', () => {
  it('handles a 248-unit meter far into a piece without looping per measure', () => {
    const meters: MeterChange[] = [
      { tick: 0, numerator: 248, denominator: 16, groups: [31, 31, 31, 31, 31, 31, 31, 31] },
    ]
    const tick = 29760 * 1_000_000 + 5
    expect(positionAt(meters, tick).measure).toBe(1_000_001)
    expect(nextMeasureStartAtOrAfter(meters, tick)).toBe(29760 * 1_000_001)
  })
})

describe('tickOfMeasure', () => {
  const meters: MeterChange[] = [
    { tick: 0, ...m(4, 4) },
    { tick: 3840, ...m(3, 4) },
  ]
  it('finds a measure’s start across meter changes', () => {
    expect(tickOfMeasure(meters, 1)).toBe(0)
    expect(tickOfMeasure(meters, 3)).toBe(3840)
    expect(tickOfMeasure(meters, 4)).toBe(5280)
  })
  it('is the inverse of positionAt', () => {
    for (let measure = 1; measure <= 20; measure++) {
      const position = positionAt(meters, tickOfMeasure(meters, measure))
      expect(position).toMatchObject({ measure, beat: 1, tickInBeat: 0 })
    }
  })
})

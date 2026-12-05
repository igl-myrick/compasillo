import { describe, expect, it } from 'vitest'
import { DEFAULT_GRID, GRID_TICKS } from '../model/grid'
import type { MeterChange } from '../model/types'
import { gridCellStart, snapDurationTicks, snapStartTick } from './snapping'

describe('gridCellStart', () => {
  it('floors to the cell in 4/4', () => {
    const m = [{ tick: 0, numerator: 4, denominator: 4 }] satisfies MeterChange[]
    expect(gridCellStart(m, 239, 'eighth')).toBe(0)
    expect(gridCellStart(m, 240, 'eighth')).toBe(240)
    expect(gridCellStart(m, 1919, 'quarter')).toBe(1440)
  })
  it('restarts cells at each measure', () => {
    const m = [{ tick: 0, numerator: 7, denominator: 8 }] satisfies MeterChange[]
    expect(gridCellStart(m, 1600, 'quarter')).toBe(1440)
    expect(gridCellStart(m, 1700, 'quarter')).toBe(1680)
  })
  it('truncates with no grid', () => {
    const m = [{ tick: 0, numerator: 4, denominator: 4 }] satisfies MeterChange[]
    expect(gridCellStart(m, 123.7, 'none')).toBe(123)
    expect(gridCellStart(m, -5, 'none')).toBe(0)
  })
})

const meters = (numerator: number, denominator: 2 | 4 | 8 | 16): MeterChange[] => [
  { tick: 0, numerator, denominator },
]

describe('GRID_TICKS', () => {
  it('matches the D7 table', () => {
    expect(GRID_TICKS).toEqual({
      whole: 1920,
      half: 960,
      'half-triplet': 640,
      quarter: 480,
      'quarter-triplet': 320,
      eighth: 240,
      'eighth-triplet': 160,
      '16th': 120,
      '16th-triplet': 80,
      '32nd': 60,
      '32nd-triplet': 40,
      '64th': 30,
      '64th-triplet': 20,
    })
    expect(DEFAULT_GRID).toBe('eighth')
  })
})

describe('snapStartTick', () => {
  it.each([
    [250, 240],
    [359, 240],
    [360, 240],
    [370, 480],
  ])('4/4 eighth: %i → %i (ties go earlier)', (tick, expected) => {
    expect(snapStartTick(meters(4, 4), tick, 'eighth')).toBe(expected)
  })

  it.each([
    [590, 600],
    [520, 480],
    [1250, 1200],
  ])('5/16 quarter restarts at each measure: %i → %i', (tick, expected) => {
    expect(snapStartTick(meters(5, 16), tick, 'quarter')).toBe(expected)
  })

  it.each([
    [1100, 1200],
    [1000, 960],
    [500, 480],
  ])('5/8 quarter: %i → %i', (tick, expected) => {
    expect(snapStartTick(meters(5, 8), tick, 'quarter')).toBe(expected)
  })

  it('follows meter changes', () => {
    const changing: MeterChange[] = [
      { tick: 0, numerator: 4, denominator: 4 },
      { tick: 1920, numerator: 5, denominator: 8 },
    ]
    expect(snapStartTick(changing, 1920 + 1100, 'quarter')).toBe(3120)
  })

  it('snaps below 0 to 0', () => {
    expect(snapStartTick(meters(4, 4), -100, 'eighth')).toBe(0)
  })

  it.each([
    [333.6, 334],
    [-4, 0],
  ])('with snap off: %s → %s', (tick, expected) => {
    expect(snapStartTick(meters(4, 4), tick, 'none')).toBe(expected)
  })
})

describe('snapDurationTicks', () => {
  it.each([
    [500, 'eighth', 480],
    [100, 'eighth', 240],
    [700, 'quarter-triplet', 640],
  ] as const)('%i at %s → %i', (duration, grid, expected) => {
    expect(snapDurationTicks(duration, grid)).toBe(expected)
  })
})

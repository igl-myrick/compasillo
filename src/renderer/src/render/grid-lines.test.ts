import { describe, expect, it } from 'vitest'
import { MAX_TICK } from '@shared/constants'
import type { MeterChange } from '../model/types'
import { planGridLines } from './grid-lines'

const four: MeterChange[] = [{ tick: 0, numerator: 4, denominator: 4 }]

const ticksOf = (lines: ReturnType<typeof planGridLines>, kind: string): number[] =>
  lines.filter((l) => l.kind === kind).map((l) => l.tick)

describe('planGridLines', () => {
  it('plans downbeats, beats and eighth subdivisions in 4/4', () => {
    const lines = planGridLines(four, { from: 0, to: 1920 }, 'eighth', 0.1)
    expect(lines).toHaveLength(8)
    expect(lines[0]).toEqual({ tick: 0, kind: 'downbeat', alpha: 1, measure: 1 })
    expect(ticksOf(lines, 'beat')).toEqual([480, 960, 1440])
    expect(ticksOf(lines, 'subdivision')).toEqual([240, 720, 1200, 1680])
    expect(lines.filter((l) => l.kind === 'subdivision').every((l) => l.alpha === 1)).toBe(true)
    expect(lines.map((l) => l.tick)).toEqual([...lines.map((l) => l.tick)].sort((a, b) => a - b))
  })

  it('fades subdivisions out as they get close together', () => {
    const faded = planGridLines(four, { from: 0, to: 1920 }, 'eighth', 0.03)
    const sub = faded.find((l) => l.kind === 'subdivision')
    expect(sub?.alpha).toBeCloseTo(0.2)
    const gone = planGridLines(four, { from: 0, to: 1920 }, 'eighth', 0.025)
    expect(ticksOf(gone, 'subdivision')).toEqual([])
    expect(ticksOf(gone, 'beat')).toEqual([480, 960, 1440])
  })

  it('follows beat groups', () => {
    const meters: MeterChange[] = [{ tick: 0, numerator: 8, denominator: 8, groups: [3, 3, 2] }]
    const lines = planGridLines(meters, { from: 0, to: 1920 }, 'eighth', 0.1)
    expect(ticksOf(lines, 'beat')).toEqual([720, 1440])
    expect(ticksOf(lines, 'subdivision')).toEqual([240, 480, 960, 1200, 1680])
  })

  it('stays inside the range, numbering measures', () => {
    const lines = planGridLines(four, { from: 1000, to: 3000 }, 'quarter', 0.1)
    expect(lines[0]?.tick).toBe(1440)
    expect(lines.find((l) => l.tick === 1920)).toEqual({
      tick: 1920,
      kind: 'downbeat',
      alpha: 1,
      measure: 2,
    })
    expect(lines.every((l) => l.tick >= 1000 && l.tick < 3000)).toBe(true)
  })

  it('follows meter changes', () => {
    const meters: MeterChange[] = [...four, { tick: 1920, numerator: 3, denominator: 4 }]
    const lines = planGridLines(meters, { from: 1920, to: 3360 }, 'quarter', 0.1)
    expect(lines.map((l) => [l.tick, l.kind])).toEqual([
      [1920, 'downbeat'],
      [2400, 'beat'],
      [2880, 'beat'],
    ])
    expect(lines[0]?.measure).toBe(2)
  })

  it('draws nothing past the length cap', () => {
    const lines = planGridLines(
      four,
      { from: MAX_TICK - 1000, to: MAX_TICK + 5000 },
      'quarter',
      0.1,
    )
    expect(lines.length).toBeGreaterThan(0)
    expect(lines.every((l) => l.tick <= MAX_TICK)).toBe(true)
  })
})

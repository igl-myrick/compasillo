import { describe, expect, it } from 'vitest'
import type { TempoChange } from '../types'
import { microsPerQuarter, roundBpm, secondsToTick, tickToSeconds } from './tempo'

const tempos: TempoChange[] = [
  { tick: 0, bpm: 120 },
  { tick: 1920, bpm: 60 },
]

describe('tickToSeconds / secondsToTick', () => {
  it('converts across a tempo change', () => {
    expect(tickToSeconds(tempos, 1920)).toBe(2)
    expect(tickToSeconds(tempos, 2400)).toBe(3)
    expect(secondsToTick(tempos, 3)).toBe(2400)
  })
  it('extrapolates negative ticks at the opening tempo', () => {
    expect(tickToSeconds(tempos, -480)).toBe(-0.5)
    expect(secondsToTick(tempos, -0.5)).toBe(-480)
  })
  it('does not drift with awkward tempos', () => {
    const awkward: TempoChange[] = [
      { tick: 0, bpm: 120.33 },
      { tick: 700, bpm: 37.5 },
      { tick: 5000, bpm: 399.99 },
      { tick: 9001, bpm: 10 },
    ]
    for (let t = 0; t <= 12000; t += 7) {
      const back = secondsToTick(awkward, tickToSeconds(awkward, t))
      expect(Math.round(back)).toBe(t)
      expect(Math.abs(back - t)).toBeLessThan(1e-6)
    }
  })
})

describe('microsPerQuarter', () => {
  it('rounds to whole microseconds', () => {
    expect(microsPerQuarter(120)).toBe(500000)
    expect(microsPerQuarter(120.33)).toBe(498629)
  })
})

describe('roundBpm', () => {
  it('rounds to two decimals', () => {
    expect(roundBpm(90.456)).toBe(90.46)
    expect(roundBpm(120)).toBe(120)
  })
})

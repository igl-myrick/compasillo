import { describe, expect, it } from 'vitest'
import { createTapTempo } from './tap-tempo'

const tapsAt = (times: number[]) => {
  let now = 0
  const tapper = createTapTempo(() => now)
  return times.map((t) => {
    now = t
    return tapper.tap()
  })
}

describe('tap tempo', () => {
  it('needs two taps', () => {
    expect(tapsAt([0])).toEqual([null])
  })

  it('averages the intervals of the last 4 taps', () => {
    expect(tapsAt([0, 500, 1000, 1500])).toEqual([null, 120, 120, 120])
    // The first interval (1000 ms) has dropped out by the fifth tap.
    expect(tapsAt([0, 1000, 1500, 2000, 2500]).at(-1)).toBe(120)
  })

  it('rounds to a whole tempo', () => {
    // 700 ms apart is 85.714… per minute.
    expect(tapsAt([0, 700]).at(-1)).toBe(86)
    expect(tapsAt([0, 499]).at(-1)).toBe(120)
  })

  it('starts over after 2 s without a tap', () => {
    expect(tapsAt([0, 500, 3000]).at(-1)).toBeNull()
  })
})

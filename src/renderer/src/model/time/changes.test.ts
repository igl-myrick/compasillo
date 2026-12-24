import { describe, expect, it } from 'vitest'
import { inForce } from './changes'

const changes = [{ tick: 0 }, { tick: 960 }, { tick: 1920 }]

describe('inForce', () => {
  it.each([
    [0, 0],
    [959, 0],
    [960, 960],
    [5000, 1920],
  ])('at tick %i is the change at %i', (tick, expected) => {
    expect(inForce(changes, tick)?.tick).toBe(expected)
  })

  it('falls back to the first change, and to undefined with none', () => {
    expect(inForce([{ tick: 480 }], 0)?.tick).toBe(480)
    expect(inForce<{ tick: number }>([], 0)).toBeUndefined()
  })
})

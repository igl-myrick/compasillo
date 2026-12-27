import { describe, expect, it } from 'vitest'
import type { MeterChange } from '../../model/types'
import { positionParts } from './position-readout'

const FOUR_FOUR: MeterChange[] = [{ tick: 0, numerator: 4, denominator: 4 }]
const SIX_EIGHT: MeterChange[] = [{ tick: 0, numerator: 6, denominator: 8 }]

describe('positionParts', () => {
  it('counts measure, beat and sixteenth from 1', () => {
    expect(positionParts(FOUR_FOUR, 0)).toBe('1 · 1 · 1')
    expect(positionParts(FOUR_FOUR, 1920 + 480 + 240)).toBe('2 · 2 · 3')
  })
  it('counts dotted beats in a compound meter', () => {
    expect(positionParts(SIX_EIGHT, 720)).toBe('1 · 2 · 1')
  })
  it('takes the fractional ticks of playback, and shows the start before the piece', () => {
    expect(positionParts(FOUR_FOUR, 479.9)).toBe('1 · 1 · 4')
    expect(positionParts(FOUR_FOUR, -300)).toBe('1 · 1 · 1')
  })
})

import { describe, expect, it } from 'vitest'
import type { MeterChange } from '../../model/types'
import { positionText } from './position-text'

const common: MeterChange[] = [{ tick: 0, numerator: 4, denominator: 4 }]
const sixEight: MeterChange[] = [{ tick: 0, numerator: 6, denominator: 8 }]

describe('positionText', () => {
  it('names a downbeat by its measure', () => {
    expect(positionText(common, 3840)).toBe('measure 3')
    expect(positionText(common, 0)).toBe('measure 1')
  })

  it('adds the beat mid-measure, with common fractions', () => {
    expect(positionText(common, 1920 + 480)).toBe('measure 2, beat 2')
    expect(positionText(common, 1920 + 720)).toBe('measure 2, beat 2½')
    expect(positionText(common, 1920 + 160)).toBe('measure 2, beat 1⅓')
    expect(positionText(common, 1920 + 120)).toBe('measure 2, beat 1¼')
    expect(positionText(common, 1920 + 360)).toBe('measure 2, beat 1¾')
    expect(positionText(common, 1920 + 320)).toBe('measure 2, beat 1⅔')
  })

  it('falls back to one decimal', () => {
    expect(positionText(common, 1920 + 480 + 192)).toBe('measure 2, beat 2.4')
  })

  it('counts dotted-quarter beats in 6/8', () => {
    expect(positionText(sixEight, 1440 + 720)).toBe('measure 2, beat 2')
    expect(positionText(sixEight, 1440 + 360)).toBe('measure 2, beat 1½')
  })
})

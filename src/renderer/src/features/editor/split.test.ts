import { describe, expect, it } from 'vitest'
import { DEFAULT_SPLIT_PITCH, clampSplitPitch, splitLabel } from './split'

describe('split helpers', () => {
  it('splits at middle C by default', () => {
    expect(DEFAULT_SPLIT_PITCH).toBe(60)
  })

  it('names the split pitch with its octave', () => {
    expect(splitLabel(60)).toBe('Split at C4')
    expect(splitLabel(61)).toBe('Split at C♯4')
    expect(splitLabel(67)).toBe('Split at G4')
    expect(splitLabel(21)).toBe('Split at A0')
  })

  it('keeps a key on each side inside the layout', () => {
    expect(clampSplitPitch(10, 88)).toBe(22)
    expect(clampSplitPitch(200, 88)).toBe(108)
    expect(clampSplitPitch(60, 88)).toBe(60)
    expect(clampSplitPitch(0, 128)).toBe(1)
    expect(clampSplitPitch(30, 61)).toBe(37)
  })
})

import { describe, expect, it } from 'vitest'
import { keyboardPitchAxis, uniformPitchAxis } from './pitch-axis'

describe('uniformPitchAxis', () => {
  const axis = uniformPitchAxis({ low: 60, high: 71 }, 10)
  it('gives every pitch the same lane', () => {
    expect(axis.extent).toBe(120)
    expect(axis.span(62)).toEqual({ start: 20, end: 30 })
  })
  it('maps offsets back to pitches', () => {
    expect(axis.pitchAt(25)).toBe(62)
    expect(axis.pitchAt(0)).toBe(60)
    expect(axis.pitchAt(119.9)).toBe(71)
    expect(axis.pitchAt(120)).toBeNull()
    expect(axis.pitchAt(-1)).toBeNull()
  })
  it('has a face equal to its span', () => {
    expect(axis.face(65)).toEqual(axis.span(65))
  })
})

describe('keyboardPitchAxis', () => {
  const axis = keyboardPitchAxis({ low: 21, high: 108 }, 12)
  const pitches = Array.from({ length: 88 }, (_, i) => 21 + i)

  it('gives every pitch a lane of 7/12 of a white key', () => {
    for (const p of pitches) {
      const s = axis.span(p)
      expect(s.end - s.start).toBeCloseTo(7)
    }
    expect(axis.span(21).start).toBeCloseTo(3)
    expect(axis.span(108).end).toBeCloseTo(619)
    expect(axis.extent).toBe(624)
  })
  it('makes consecutive lanes touch without overlapping', () => {
    for (const p of pitches.slice(0, -1)) {
      expect(axis.span(p).end).toBeCloseTo(axis.span(p + 1).start)
    }
  })
  it('returns null in the edge strips', () => {
    expect(axis.pitchAt(0)).toBeNull()
    expect(axis.pitchAt(2.9)).toBeNull()
    expect(axis.pitchAt(3)).toBe(21)
    expect(axis.pitchAt(619)).toBeNull()
    expect(axis.pitchAt(623.9)).toBeNull()
  })
  it('maps both ends of every lane back to its pitch', () => {
    for (const p of pitches) {
      const s = axis.span(p)
      expect(axis.pitchAt(s.start)).toBe(p)
      expect(axis.pitchAt(s.end - 0.01)).toBe(p)
    }
  })
  it('gives white keys their full front and black keys their lane', () => {
    // C4 is white key number 23 counting from A0 as 0 (A0, B0, then 3 octaves).
    expect(axis.face(60)).toEqual({ start: 23 * 12, end: 24 * 12 })
    expect(axis.face(61)).toEqual(axis.span(61))
  })
  it('starts at 0 for 61 and 128 keys and stays inside the extent', () => {
    expect(keyboardPitchAxis({ low: 36, high: 96 }, 12).span(36).start).toBeCloseTo(0)
    const full = keyboardPitchAxis({ low: 0, high: 127 }, 12)
    expect(full.span(0).start).toBeCloseTo(0)
    expect(full.span(127).end).toBeLessThan(full.extent)
  })
})

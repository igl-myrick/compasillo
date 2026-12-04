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
})

describe('keyboardPitchAxis', () => {
  const axis = keyboardPitchAxis({ low: 60, high: 64 }, 12)
  it('lays out white keys evenly and centers black keys on the boundaries', () => {
    expect(axis.extent).toBe(36)
    expect(axis.span(60)).toEqual({ start: 0, end: 12 })
    const cs = axis.span(61)
    expect(cs.start).toBeCloseTo(8.4)
    expect(cs.end).toBeCloseTo(15.6)
    expect(axis.span(62)).toEqual({ start: 12, end: 24 })
    const ds = axis.span(63)
    expect(ds.start).toBeCloseTo(20.4)
    expect(ds.end).toBeCloseTo(27.6)
    expect(axis.span(64)).toEqual({ start: 24, end: 36 })
  })
  it('checks black keys first', () => {
    expect(axis.pitchAt(10)).toBe(61)
    expect(axis.pitchAt(5)).toBe(60)
    expect(axis.pitchAt(16)).toBe(62)
    expect(axis.pitchAt(36)).toBeNull()
  })
  it('handles the 88-key range', () => {
    const piano = keyboardPitchAxis({ low: 21, high: 108 }, 10)
    expect(piano.extent).toBe(520)
    expect(piano.span(21)).toEqual({ start: 0, end: 10 })
    expect(piano.pitchAt(519)).toBe(108)
  })
})

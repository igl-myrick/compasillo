import { describe, expect, it } from 'vitest'
import type { Note } from '../model/types'
import { noteAt, notesInRect } from './hit-test'
import { keyboardPitchAxis, uniformPitchAxis } from './pitch-axis'
import type { ViewParams } from './transform'

const n = (id: string, pitch: number, startTick: number, durationTicks = 480): Note => ({
  id,
  pitch,
  startTick,
  durationTicks,
  velocity: 80,
  hand: null,
})

const view = (pitch = uniformPitchAxis({ low: 60, high: 71 }, 10)): ViewParams => ({
  orientation: 'falling',
  time: { kind: 'musical', pxPerTick: 0.1 },
  pitch,
  scrollTick: 0,
  pitchScrollPx: 0,
  viewport: { width: 400, height: 400 },
})

describe('noteAt', () => {
  it('prefers the black-key note where it covers a white one', () => {
    const v = view(keyboardPitchAxis({ low: 60, high: 64 }, 12))
    const notes = [n('white', 62, 0), n('black', 61, 0)]
    expect(noteAt(v, notes, 14, 390)).toBe('black')
    expect(noteAt(v, notes, 20, 390)).toBe('white')
  })
  it('prefers the later start among equals', () => {
    const v = view()
    const notes = [n('early', 62, 0, 960), n('late', 62, 480, 480)]
    // Overlapping rects can't occur in a valid track, but hit-testing must still choose.
    expect(noteAt(v, notes, 25, 340)).toBe('late')
  })
  it('returns null over empty space', () => {
    expect(noteAt(view(), [n('a', 62, 0)], 100, 100)).toBeNull()
  })
})

describe('notesInRect', () => {
  it('returns every note the rect touches', () => {
    const notes = [n('a', 60, 0), n('b', 61, 480), n('c', 70, 2000)]
    expect(notesInRect(view(), notes, { x: 0, y: 300, width: 25, height: 100 })).toEqual(['a', 'b'])
  })
  it('accepts a rect dragged up and to the left', () => {
    const notes = [n('a', 60, 0)]
    expect(notesInRect(view(), notes, { x: 25, y: 400, width: -25, height: -50 })).toEqual(['a'])
  })
})

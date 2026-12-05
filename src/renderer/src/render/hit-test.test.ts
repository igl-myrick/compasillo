import { describe, expect, it } from 'vitest'
import type { Note } from '../model/types'
import { endEdgeAt, noteAt, notesInRect } from './hit-test'
import { keyboardPitchAxis, uniformPitchAxis } from './pitch-axis'
import { noteRect, type Orientation, type ViewParams } from './transform'

const n = (id: string, pitch: number, startTick: number, durationTicks = 480): Note => ({
  id,
  pitch,
  startTick,
  durationTicks,
  velocity: 80,
  hand: null,
})

const view = (
  pitch = uniformPitchAxis({ low: 60, high: 71 }, 10),
  orientation: Orientation = 'falling',
  pxPerTick = 0.1,
): ViewParams => ({
  orientation,
  time: { kind: 'musical', pxPerTick },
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

describe.each<Orientation>(['falling', 'roll'])('endEdgeAt (%s)', (orientation) => {
  // A point `past` px beyond the note's end along the time axis (negative: inside),
  // centered across the lane. The growth direction of a longer note says which way is "past".
  const pointAt = (v: ViewParams, note: Note, past: number): { x: number; y: number } => {
    const r = noteRect(v, note)
    const longer = noteRect(v, { ...note, durationTicks: note.durationTicks + 1000 })
    const mid = { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    if (longer.x + longer.width > r.x + r.width) return { x: r.x + r.width + past, y: mid.y }
    if (longer.x < r.x) return { x: r.x - past, y: mid.y }
    return { x: mid.x, y: r.y - past }
  }
  const hits = (v: ViewParams, notes: Note[], past: number, of: Note) => {
    const pt = pointAt(v, of, past)
    return endEdgeAt(v, notes, pt.x, pt.y)
  }

  it('hits 5px past the end and 1px inside, but not 3px inside', () => {
    const v = view(undefined, orientation)
    const a = n('a', 62, 0, 480)
    expect(hits(v, [a], 5, a)).toBe('a')
    expect(hits(v, [a], -1, a)).toBe('a')
    expect(hits(v, [a], -3, a)).toBeNull()
    expect(hits(v, [a], 8, a)).toBeNull()
  })

  it('gives a very short note no resize zone in its middle', () => {
    const v = view(undefined, orientation, 0.01)
    const a = n('a', 62, 0, 20)
    const r = noteRect(v, a)
    const mid = { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    expect(endEdgeAt(v, [a], mid.x, mid.y)).toBeNull()
    expect(noteAt(v, [a], mid.x, mid.y)).toBe('a')
  })

  it('gives a touching same-pitch seam 3px each side for the earlier note', () => {
    const v = view(undefined, orientation)
    const early = n('early', 62, 0, 480)
    const late = n('late', 62, 480, 480)
    const notes = [early, late]
    expect(hits(v, notes, -2, early)).toBe('early')
    expect(hits(v, notes, 2, early)).toBe('early')
    expect(hits(v, notes, 5, early)).toBeNull()
    const pt = pointAt(v, early, 5)
    expect(noteAt(v, notes, pt.x, pt.y)).toBe('late')
  })

  it('ignores points beside the note across the lane', () => {
    const v = view(undefined, orientation)
    const a = n('a', 62, 0, 480)
    const p = pointAt(v, a, 2)
    const off = orientation === 'falling' ? { x: p.x + 30, y: p.y } : { x: p.x, y: p.y - 30 }
    expect(endEdgeAt(v, [a], off.x, off.y)).toBeNull()
  })
})

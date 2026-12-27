import { describe, expect, it } from 'vitest'
import { keyboardPitchAxis, uniformPitchAxis } from './pitch-axis'
import {
  musicAt,
  noteRect,
  placeAt,
  pointAt,
  tickLine,
  timeDirection,
  visiblePitchRange,
  visibleTickRange,
  type Orientation,
  type ViewParams,
} from './transform'

const view = (orientation: Orientation, overrides: Partial<ViewParams> = {}): ViewParams => ({
  orientation,
  time: { kind: 'musical', pxPerTick: 0.1 },
  pitch: uniformPitchAxis({ low: 60, high: 71 }, 10),
  scrollTick: 0,
  pitchScrollPx: 0,
  viewport: { width: 400, height: 400 },
  ...overrides,
})

const note = { pitch: 62, startTick: 480, durationTicks: 480 }

describe('noteRect', () => {
  it('falling: pitch along x, time up from the bottom', () => {
    const r = noteRect(view('falling'), note)
    expect(r.x).toBeCloseTo(20)
    expect(r.y).toBeCloseTo(304)
    expect(r.width).toBeCloseTo(10)
    expect(r.height).toBeCloseTo(48)
  })
  it('roll: time along x, pitch up from the bottom', () => {
    const r = noteRect(view('roll'), note)
    expect(r.x).toBeCloseTo(48)
    expect(r.y).toBeCloseTo(370)
    expect(r.width).toBeCloseTo(48)
    expect(r.height).toBeCloseTo(10)
  })
  it('applies both scrolls', () => {
    const r = noteRect(view('roll', { scrollTick: 480, pitchScrollPx: 20 }), note)
    expect(r.x).toBeCloseTo(0)
    expect(r.y).toBeCloseTo(390)
  })
})

describe('musicAt', () => {
  it('falling', () => {
    const m = musicAt(view('falling'), 25, 330)
    expect(m.pitch).toBe(62)
    expect(m.tick).toBeCloseTo(700)
  })
  it('roll', () => {
    const m = musicAt(view('roll'), 60, 375)
    expect(m.pitch).toBe(62)
    expect(m.tick).toBeCloseTo(600)
  })
  it('returns a null pitch off the keyboard', () => {
    expect(musicAt(view('falling'), 300, 200).pitch).toBeNull()
  })

  it.each<Orientation>(['falling', 'roll'])(
    'round trips through the centre of a note rect (%s)',
    (orientation) => {
      const notes = [
        { pitch: 60, startTick: 0, durationTicks: 120 },
        { pitch: 66, startTick: 1000, durationTicks: 7 },
        { pitch: 71, startTick: 2500, durationTicks: 900 },
      ]
      for (const pitch of [
        uniformPitchAxis({ low: 60, high: 71 }, 10),
        keyboardPitchAxis({ low: 60, high: 71 }, 14),
      ]) {
        for (const n of notes) {
          const v = view(orientation, { pitch, scrollTick: 200, pitchScrollPx: 3 })
          const r = noteRect(v, n)
          const m = musicAt(v, r.x + r.width / 2, r.y + r.height / 2)
          expect(m.pitch).toBe(n.pitch)
          expect(m.tick).toBeGreaterThanOrEqual(n.startTick)
          expect(m.tick).toBeLessThan(n.startTick + n.durationTicks)
        }
      }
    },
  )
})

describe('visible ranges', () => {
  it('falling shows a tick span up the screen', () => {
    expect(visibleTickRange(view('falling'))).toEqual({ from: 0, to: 4000 })
    expect(visibleTickRange(view('roll', { scrollTick: 100 }))).toEqual({ from: 100, to: 4100 })
  })
  it('limits pitches to what is on screen', () => {
    expect(visiblePitchRange(view('falling', { viewport: { width: 35, height: 400 } }))).toEqual({
      low: 60,
      high: 63,
    })
    expect(visiblePitchRange(view('roll'))).toEqual({ low: 60, high: 71 })
  })
})

describe('timeDirection', () => {
  it('points up in falling and right in the roll', () => {
    expect(timeDirection(view('falling'))).toEqual({ x: 0, y: -1 })
    expect(timeDirection(view('roll'))).toEqual({ x: 1, y: 0 })
  })
})

describe('tickLine', () => {
  const viewport = { width: 800, height: 600 }
  it('crosses the whole note area at the tick, from its top-left end', () => {
    expect(tickLine(view('falling', { viewport }), 480)).toEqual({
      from: { x: 0, y: 552 },
      to: { x: 800, y: 552 },
    })
    expect(tickLine(view('roll', { viewport }), 480)).toEqual({
      from: { x: 48, y: 0 },
      to: { x: 48, y: 600 },
    })
  })
  it('follows the scroll', () => {
    const line = tickLine(view('roll', { viewport, scrollTick: 240 }), 480)
    expect(line.from.x).toBeCloseTo(24)
  })
})

describe.each<Orientation>(['falling', 'roll'])('a place in the music (%s)', (orientation) => {
  const center = (v: ViewParams) => {
    const r = noteRect(v, note)
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }

  it('stays on the same music when the view scrolls and zooms', () => {
    const before = view(orientation)
    const after = view(orientation, {
      time: { kind: 'musical', pxPerTick: 0.25 },
      scrollTick: 2000,
      pitchScrollPx: 35,
    })
    const from = center(before)
    const to = pointAt(after, placeAt(before, from.x, from.y))
    expect(to.x).toBeCloseTo(center(after).x)
    expect(to.y).toBeCloseTo(center(after).y)
  })

  it('stays on the same key when the keys change size', () => {
    const before = view(orientation)
    const after = view(orientation, { pitch: uniformPitchAxis({ low: 60, high: 71 }, 25) })
    const from = center(before)
    const to = pointAt(after, placeAt(before, from.x, from.y))
    expect(musicAt(after, to.x, to.y).pitch).toBe(note.pitch)
  })
})

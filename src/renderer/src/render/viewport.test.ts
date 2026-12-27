import { describe, expect, it } from 'vitest'
import { LAYOUT_RANGES, MAX_TICK } from '@shared/constants'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import type { Note, Project } from '../model/types'
import { noteRect } from './transform'
import {
  DEFAULT_PX_PER_TICK,
  ZOOM_LIMITS,
  centerPitchScroll,
  contentEndTick,
  followScroll,
  layoutCanvas,
  maxScrollTick,
  scrollPitchBy,
  scrollTimeBy,
  timeExtentPx,
  viewParams,
  whiteKeyCount,
  zoomAt,
  type ViewState,
} from './viewport'

const R88 = LAYOUT_RANGES[88]

const project = (notes: Array<Partial<Note>> = []): Project => {
  const p = createProject({}, sequentialIds('t'))
  const track = p.tracks[0]
  if (track) {
    track.notes = notes.map((n, i) => ({
      id: `n${String(i)}`,
      pitch: 60,
      startTick: 0,
      durationTicks: 480,
      velocity: 80,
      hand: null,
      ...n,
    }))
  }
  return p
}

const state = (over: Partial<ViewState> = {}): ViewState => ({
  orientation: 'falling',
  pxPerTick: DEFAULT_PX_PER_TICK,
  scrollTick: 0,
  pitchScrollPx: 0,
  ...over,
})

describe('whiteKeyCount', () => {
  it('counts the white keys of each layout', () => {
    expect(whiteKeyCount(LAYOUT_RANGES[88])).toBe(52)
    expect(whiteKeyCount(LAYOUT_RANGES[61])).toBe(36)
    expect(whiteKeyCount(LAYOUT_RANGES[128])).toBe(75)
  })
})

describe('layoutCanvas', () => {
  it('puts the keyboard at the bottom in falling view', () => {
    const l = layoutCanvas('falling', { width: 1040, height: 800 }, R88)
    expect(l.noteArea).toEqual({ x: 0, y: 0, width: 1040, height: 700 })
    expect(l.keyboard).toEqual({ x: 0, y: 700, width: 1040, height: 100 })
    expect(l.pitch.extent).toBe(1040)
  })

  it('puts the keyboard on the left in the piano roll', () => {
    const l = layoutCanvas('roll', { width: 1000, height: 600 }, R88)
    expect(l.keyboard).toEqual({ x: 0, y: 0, width: 72, height: 600 })
    expect(l.noteArea).toEqual({ x: 72, y: 0, width: 928, height: 600 })
    expect(l.pitch.extent).toBe(1232)
  })

  it('never goes negative at zero size', () => {
    for (const o of ['falling', 'roll'] as const) {
      const l = layoutCanvas(o, { width: 0, height: 0 }, R88)
      for (const r of [l.noteArea, l.keyboard]) {
        expect(r.width).toBeGreaterThanOrEqual(0)
        expect(r.height).toBeGreaterThanOrEqual(0)
        expect(Number.isNaN(r.x + r.y + r.width + r.height)).toBe(false)
      }
    }
  })
})

describe('viewParams', () => {
  it('measures from the note area’s corner', () => {
    const l = layoutCanvas('roll', { width: 1000, height: 600 }, R88)
    const v = viewParams(state({ orientation: 'roll' }), l)
    expect(v.viewport).toEqual({ width: 928, height: 600 })
    expect(noteRect(v, { startTick: 0, durationTicks: 480, pitch: 60 }).x).toBe(0)
  })
})

describe('content and scroll limits', () => {
  it('ends the content at the end of a measure', () => {
    expect(contentEndTick(project())).toBe(15360)
    expect(contentEndTick(project([{ startTick: 1520, durationTicks: 480 }]))).toBe(3840)
    expect(contentEndTick(project([{ startTick: 1600, durationTicks: 400 }]))).toBe(3840)
    expect(contentEndTick(project([{ startTick: 1440, durationTicks: 480 }]))).toBe(1920)
  })

  it('lets you scroll 16 measures past the content', () => {
    expect(maxScrollTick(project())).toBe(46080)
  })

  it('stops at the length cap', () => {
    const p = project([{ startTick: MAX_TICK - 480, durationTicks: 480 }])
    expect(contentEndTick(p)).toBe(MAX_TICK)
    expect(maxScrollTick(p)).toBe(MAX_TICK)
  })
})

describe('zoomAt', () => {
  it('keeps the tick under the anchor still', () => {
    const z = zoomAt(state(), 2, 240, project())
    expect(z.pxPerTick).toBeCloseTo(0.2)
    expect(z.scrollTick).toBeCloseTo(1200)
  })

  it('clamps to the zoom limits', () => {
    expect(zoomAt(state(), 100, 0, project()).pxPerTick).toBe(ZOOM_LIMITS.max)
    expect(zoomAt(state(), 0.0001, 0, project()).pxPerTick).toBe(ZOOM_LIMITS.min)
  })

  it('never scrolls before tick 0', () => {
    expect(zoomAt(state(), 0.5, 600, project()).scrollTick).toBe(0)
  })

  it('ignores a nonsense factor', () => {
    expect(zoomAt(state(), NaN, 100, project())).toEqual(state())
    expect(zoomAt(state(), 0, 100, project())).toEqual(state())
  })
})

describe('scrolling', () => {
  it('clamps time scroll to the content', () => {
    const p = project()
    expect(scrollTimeBy(state(), -1e9, p).scrollTick).toBe(0)
    expect(scrollTimeBy(state(), 1e9, p).scrollTick).toBe(maxScrollTick(p))
    expect(scrollTimeBy(state(), 100, p).scrollTick).toBeCloseTo(1000)
  })

  it('clamps pitch scroll to the keyboard', () => {
    const l = layoutCanvas('roll', { width: 1000, height: 600 }, R88)
    const s = state({ orientation: 'roll' })
    expect(scrollPitchBy(s, -500, l).pitchScrollPx).toBe(0)
    expect(scrollPitchBy(s, 1e6, l).pitchScrollPx).toBe(632)
    expect(
      scrollPitchBy(state(), 100, layoutCanvas('falling', { width: 1040, height: 800 }, R88))
        .pitchScrollPx,
    ).toBe(0)
  })
})

describe('timeExtentPx', () => {
  it('is the note area along the time axis', () => {
    expect(
      timeExtentPx('falling', layoutCanvas('falling', { width: 1040, height: 800 }, R88)),
    ).toBe(700)
  })
})

describe('centerPitchScroll', () => {
  it('centers middle C in an empty piano roll', () => {
    expect(
      centerPitchScroll(project(), layoutCanvas('roll', { width: 1000, height: 600 }, R88)),
    ).toBe(253)
  })

  it('is 0 when every key fits', () => {
    expect(
      centerPitchScroll(project(), layoutCanvas('roll', { width: 1000, height: 1300 }, R88)),
    ).toBe(0)
  })

  it('centers the notes’ range', () => {
    const p = project([{ pitch: 70 }, { pitch: 80, startTick: 960 }])
    // Midpoint 75 is lane 54 from A0, centered at 54 × 14 + 7 = 763; minus half of 600.
    expect(centerPitchScroll(p, layoutCanvas('roll', { width: 1000, height: 600 }, R88))).toBe(463)
  })
})

describe('followScroll', () => {
  const size = { width: 1072, height: 800 }
  const falling = layoutCanvas('falling', size, R88)
  // A 1000px note area shows 10,000 ticks at 0.1px per tick.
  const roll = layoutCanvas('roll', size, R88)

  it('keeps the playhead on the keyboard edge in falling', () => {
    expect(followScroll(state(), falling, 1234.5)).toBe(1234.5)
    expect(followScroll(state(), falling, -300)).toBe(0)
  })

  it('pages the roll when the playhead passes 90% of it', () => {
    const at = (tick: number, scrollTick = 0): number =>
      followScroll(state({ orientation: 'roll', scrollTick }), roll, tick)
    expect(at(0)).toBe(0)
    expect(at(8900)).toBe(0)
    expect(at(9100)).toBe(8100)
    // Off screen on either side.
    expect(at(30000)).toBe(29000)
    expect(at(4000, 20000)).toBe(3000)
    expect(at(100, 20000)).toBe(0)
  })
})

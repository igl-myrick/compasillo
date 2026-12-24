import { describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import type { Project } from '../model/types'
import {
  labelRect,
  labelText,
  notchParts,
  markerAt,
  planMarkers,
  tabOutline,
  tabRect,
  type MarkerLabel,
} from './markers'
import { uniformPitchAxis } from './pitch-axis'
import { noteRect, type Orientation, type Rect, type ViewParams } from './transform'

const project = (edit: (p: Project) => void = () => {}): Project => {
  const p = createProject({}, sequentialIds('t'))
  edit(p)
  return p
}

const view = (orientation: Orientation, scrollTick = 0): ViewParams => ({
  orientation,
  time: { kind: 'musical', pxPerTick: 0.1 },
  pitch: uniformPitchAxis({ low: 60, high: 71 }, 20),
  scrollTick,
  pitchScrollPx: 0,
  viewport: { width: 400, height: 300 },
})

const everything = { from: 0, to: 20_000 }
const center = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })

describe('planMarkers', () => {
  it('labels a downbeat with its tempo, meter and key in that order', () => {
    const p = project((q) => {
      q.tempoChanges.push({ tick: 3840, bpm: 88 })
      q.meterChanges.push({ tick: 3840, numerator: 3, denominator: 4 })
      q.keyChanges.push({ tick: 3840, tonic: 'C#', mode: 'minor' })
    })
    const labels = planMarkers(p, everything).labels.filter((l) => l.tick > 0)
    expect(labels.map((l) => [l.measure, labelText(l.parts)])).toEqual([[3, '♩=88, 3/4, C♯m']])
  })

  it('shows tempo in the meter’s beat (D6)', () => {
    const p = project((q) => {
      q.meterChanges[0] = { tick: 0, numerator: 6, denominator: 8 }
      q.tempoChanges[0] = { tick: 0, bpm: 60 }
    })
    expect(labelText(planMarkers(p, everything).labels[0]?.parts ?? [])).toBe('♩.=40, 6/8, C')
  })

  it('always labels measure 1', () => {
    const labels = planMarkers(project(), { from: 0, to: 4000 }).labels
    expect(labels.map((l) => [l.tick, l.measure])).toEqual([[0, 1]])
  })

  it('puts a mid-measure tempo in notches, not labels', () => {
    const p = project((q) => q.tempoChanges.push({ tick: 2400, bpm: 92 }))
    const plan = planMarkers(p, everything)
    expect(plan.notches).toEqual([{ tick: 2400, bpm: 92 }])
    expect(plan.labels.map((l) => l.tick)).toEqual([0])
  })

  it('gives every downbeat in range a tab, numbered from where the range starts', () => {
    const tabs = planMarkers(project(), { from: 3000, to: 8000 }).tabs
    expect(tabs).toEqual([
      { tick: 3840, measure: 3 },
      { tick: 5760, measure: 4 },
      { tick: 7680, measure: 5 },
    ])
  })
})

describe('tabRect', () => {
  // The two screen points where the downbeat line crosses the lowest and highest
  // lanes, taken from noteRect: the tab must sit on the line at whichever end of it
  // is nearer the top-left corner.
  const lineEnds = (v: ViewParams, tick: number) => {
    const lo = center(noteRect(v, { startTick: tick, durationTicks: 0, pitch: 60 }))
    const hi = center(noteRect(v, { startTick: tick, durationTicks: 0, pitch: 71 }))
    return { lo, hi }
  }

  for (const orientation of ['falling', 'roll'] as const) {
    it(`sits on the line at its top-left end (${orientation})`, () => {
      const v = view(orientation)
      const tick = 1920
      const { lo, hi } = lineEnds(v, tick)
      // The body: its first two corners are one side of the line, its last is the other.
      const outline = tabOutline(v, tick)
      const [a] = outline
      const z = outline.at(-1)
      if (!a || !z) throw new Error('no outline')
      const horizontal = lo.y === hi.y
      if (horizontal) {
        expect((a.y + z.y) / 2).toBeCloseTo(lo.y)
        expect(a.x).toBeLessThan(Math.min(lo.x, hi.x))
      } else {
        expect((a.x + z.x) / 2).toBeCloseTo(lo.x)
        expect(a.y).toBeLessThan(Math.min(lo.y, hi.y))
      }
    })

    it(`is about twice as long as it is wide, with a step toward earlier time (${orientation})`, () => {
      const v = view(orientation)
      const tick = 1920
      const r = tabRect(v, tick)
      const line = center(noteRect(v, { startTick: tick, durationTicks: 0, pitch: 60 }))
      const earlier = center(noteRect(v, { startTick: tick - 480, durationTicks: 0, pitch: 60 }))
      const horizontal = orientation === 'falling'
      expect(horizontal ? r.width : r.height).toBe(28)
      // The body reaches 2px each side of the line, the step 3px more on the earlier side.
      const across = horizontal ? [r.y, r.y + r.height] : [r.x, r.x + r.width]
      const lineAt = horizontal ? line.y : line.x
      const earlierSide = horizontal ? Math.sign(earlier.y - line.y) : Math.sign(earlier.x - line.x)
      const [near, far] = earlierSide > 0 ? across : [...across].reverse()
      expect(Math.abs((near ?? 0) - lineAt)).toBeCloseTo(2)
      expect(Math.abs((far ?? 0) - lineAt)).toBeCloseTo(5)
      // Six corners: the step's inner side is a 45° diagonal, not a right angle.
      const outline = tabOutline(v, tick)
      expect(outline).toHaveLength(6)
      const [, , , foot, slope] = outline
      if (!foot || !slope) throw new Error('no step')
      const dAlong = horizontal ? foot.x - slope.x : foot.y - slope.y
      const dAcross = horizontal ? foot.y - slope.y : foot.x - slope.x
      expect(Math.abs(dAlong)).toBeCloseTo(3)
      expect(Math.abs(dAcross)).toBeCloseTo(3)
    })
  }

  it('is at the left end in falling and the top end in the roll', () => {
    const falling = tabRect(view('falling'), 1920)
    const roll = tabRect(view('roll'), 1920)
    expect(falling.x).toBe(0)
    expect(roll.y).toBe(0)
    // Long side along the line.
    expect(falling.width).toBeGreaterThan(falling.height)
    expect(roll.height).toBeGreaterThan(roll.width)
  })
})

describe('labelRect', () => {
  for (const orientation of ['falling', 'roll'] as const) {
    it(`starts just past the tab, centered on the line (${orientation})`, () => {
      const v = view(orientation)
      const tab = tabRect(v, 1920)
      const label = labelRect(v, 1920, 60)
      const line = center(noteRect(v, { startTick: 1920, durationTicks: 0, pitch: 60 }))
      if (orientation === 'falling') {
        expect(label.x).toBe(tab.x + tab.width + 6)
        expect(label.y + label.height / 2).toBeCloseTo(line.y)
      } else {
        expect(label.y).toBe(tab.y + tab.height + 6)
        expect(label.x + label.width / 2).toBeCloseTo(line.x)
      }
    })
  }
})

describe("measure 1's tab", () => {
  for (const orientation of ['falling', 'roll'] as const) {
    it(`keeps its body inside the area and only its step past the edge (${orientation})`, () => {
      const v = view(orientation)
      // The body is the first two corners and the last; the step is the rest.
      const outline = tabOutline(v, 0)
      const body = [outline[0], outline[1], outline.at(-1)].filter((p) => p !== undefined)
      const step = outline.slice(2, -1)
      if (orientation === 'falling') {
        const h = v.viewport.height
        expect(Math.max(...body.map((p) => p.y))).toBe(h)
        expect(Math.min(...body.map((p) => p.y))).toBe(h - 4)
        expect(Math.max(...step.map((p) => p.y))).toBe(h + 3)
      } else {
        expect(Math.min(...body.map((p) => p.x))).toBe(0)
        expect(Math.max(...body.map((p) => p.x))).toBe(4)
        expect(Math.min(...step.map((p) => p.x))).toBe(-3)
      }
    })

    it(`can still be hit 8px into the area (${orientation})`, () => {
      const v = view(orientation)
      const r = tabRect(v, 0)
      if (orientation === 'falling') {
        expect(r.height).toBe(8)
        expect(r.y + r.height).toBe(v.viewport.height)
        expect(markerAt(v, project(), 10, v.viewport.height - 7, () => 0)).toMatchObject({
          kind: 'tab',
          measure: 1,
        })
      } else {
        expect(r.width).toBe(8)
        expect(r.x).toBe(0)
        expect(markerAt(v, project(), 7, 10, () => 0)).toMatchObject({ kind: 'tab', measure: 1 })
      }
    })
  }
})

describe('markers at the edge', () => {
  for (const orientation of ['falling', 'roll'] as const) {
    it(`keeps measure 1's tab and label inside the area (${orientation})`, () => {
      const v = view(orientation)
      for (const r of [tabRect(v, 0), labelRect(v, 0, 80)]) {
        expect(r.x).toBeGreaterThanOrEqual(0)
        expect(r.y).toBeGreaterThanOrEqual(0)
        expect(r.x + r.width).toBeLessThanOrEqual(v.viewport.width)
        expect(r.y + r.height).toBeLessThanOrEqual(v.viewport.height)
      }
    })
  }
})

describe('markerAt', () => {
  const width = (label: MarkerLabel) => (label.parts.length > 0 ? 60 : 0)

  for (const orientation of ['falling', 'roll'] as const) {
    it(`finds a tab under the pointer (${orientation})`, () => {
      const v = view(orientation)
      const c = center(tabRect(v, 1920))
      expect(markerAt(v, project(), c.x, c.y, width)).toEqual({
        kind: 'tab',
        measure: 2,
        tick: 1920,
      })
    })
  }

  it('finds a label and a notch', () => {
    const p = project((q) => {
      q.keyChanges.push({ tick: 1920, tonic: 'G', mode: 'major' })
      q.tempoChanges.push({ tick: 960, bpm: 92 })
    })
    const v = view('falling')
    // The line at tick 1920 is 192px up from the bottom; its label starts past the tab.
    expect(markerAt(v, p, 60, 300 - 192, width)).toEqual({ kind: 'label', measure: 2, tick: 1920 })
    const notch = markerAt(v, p, 4, 300 - 96, width)
    expect(notch).toEqual({ kind: 'notch', tick: 960 })
  })

  it('finds nothing away from every marker', () => {
    const v = view('falling')
    expect(markerAt(v, project(), 200, 150, width)).toBeNull()
  })
})

describe('notchParts', () => {
  it('names the tempo in the unit of the meter it falls in', () => {
    const p = project((q) => {
      q.tempoChanges.push({ tick: 2400, bpm: 90 })
    })
    expect(labelText(notchParts(p, 2400))).toBe('♩=90, mid-measure')
    const compound = project((q) => {
      q.meterChanges[0] = { tick: 0, numerator: 6, denominator: 8 }
      q.tempoChanges.push({ tick: 720, bpm: 90 })
    })
    expect(labelText(notchParts(compound, 720))).toBe('♩.=60, mid-measure')
  })
})

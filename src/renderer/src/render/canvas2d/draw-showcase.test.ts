import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LAYOUT_RANGES } from '@shared/constants'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note, Project, ShowcaseSettings } from '../../model/types'
import type { ShowcaseFrame } from '../renderer'
import { showcaseTimeline } from '../showcase-timeline'
import { createRecordingContext, FakePath2D, type RecordedCall } from '../testing/recording-context'
import { buildTheme } from '../tokens'
import { layoutCanvas } from '../viewport'
import { drawShowcaseFrame } from './draw-showcase'

beforeEach(() => {
  vi.stubGlobal('Path2D', FakePath2D)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const { colors } = buildTheme()
const layout = layoutCanvas('falling', { width: 1040, height: 800 }, LAYOUT_RANGES[88])

const note = (over: Partial<Note>): Note => ({
  id: 'a',
  pitch: 60,
  startTick: 0,
  durationTicks: 480,
  velocity: 80,
  hand: 'right',
  ...over,
})
const withNotes = (notes: Note[], showcase: Partial<ShowcaseSettings> = {}): Project => {
  const base = createProject({}, sequentialIds('p'))
  return {
    ...base,
    tracks: base.tracks.map((t) => ({ ...t, notes })),
    showcase: { ...base.showcase, ...showcase },
  }
}
const frameAt = (project: Project, tick: number): ShowcaseFrame => ({
  project,
  layout,
  theme: buildTheme(),
  tick,
  timeline: showcaseTimeline(project),
})
const draw = (frame: ShowcaseFrame, ctx = createRecordingContext()): RecordedCall[] => {
  const before = ctx.calls.length
  drawShowcaseFrame(ctx, frame)
  return ctx.calls.slice(before)
}
/** Note bodies are the only rounded rects in a frame without hand side bars. */
const noteRects = (calls: RecordedCall[]): number[][] =>
  calls.filter((c) => c.op === 'roundRect').map((c) => c.args as number[])
/** The colors keys are filled in; notes use fill, not fillRect. */
const keyFills = (calls: RecordedCall[]): Set<unknown> => {
  const used = new Set<unknown>()
  let style: unknown
  for (const c of calls) {
    if (c.op === 'set:fillStyle') style = c.args[0]
    if (c.op === 'fillRect') used.add(style)
  }
  return used
}

describe('a Showcase frame', () => {
  it('is empty at the lead-in, with the first note just out of sight', () => {
    const project = withNotes([note({})])
    const { leadInTick } = showcaseTimeline(project)
    expect(noteRects(draw(frameAt(project, leadInTick)))).toEqual([])
    expect(noteRects(draw(frameAt(project, leadInTick + 1)))).toHaveLength(1)
  })

  it('a note reaches the keyboard as it starts, and lights its key in the hand color', () => {
    const project = withNotes([note({}), note({ id: 'b', pitch: 61, hand: 'left' })])
    const calls = draw(frameAt(project, 0))
    for (const [, y = 0, , height = 0] of noteRects(calls)) {
      expect(y + height).toBeCloseTo(layout.noteArea.height, 6)
    }
    const keys = keyFills(calls)
    expect(keys).toContain(colors['hand.right'])
    expect(keys).toContain(colors['hand.left.black'])
  })

  it('no key is lit before the first note or after the last', () => {
    const project = withNotes([note({})])
    for (const tick of [-10, 480, showcaseTimeline(project).endTick]) {
      expect(keyFills(draw(frameAt(project, tick)))).not.toContain(colors['hand.right'])
    }
  })

  it('has no text, playhead or measure numbers', () => {
    const calls = draw(frameAt(withNotes([note({})]), 100))
    expect(calls.filter((c) => c.op === 'fillText')).toEqual([])
  })

  it('depends only on the position, not on what was drawn before', () => {
    const project = withNotes([note({}), note({ id: 'b', startTick: 960, hand: 'left' })])
    const ctx = createRecordingContext()
    // As text: each frame has its own gradient objects.
    const recorded = (tick: number): string => JSON.stringify(draw(frameAt(project, tick), ctx))
    const first = recorded(200)
    expect(recorded(1000)).not.toBe(first)
    expect(recorded(200)).toBe(first)
  })
})

describe('the background', () => {
  const stops = (background: string): unknown[] =>
    draw(frameAt(withNotes([], { background }), 0))
      .filter((c) => c.op === 'addColorStop')
      .map((c) => c.args[1])

  it('runs from the top color to the bottom one', () => {
    expect(stops('ember')).toEqual(expect.arrayContaining(['#140d0b', '#2d1a14']))
  })

  it('is Midnight for an unknown preset', () => {
    expect(stops('aurora')).toEqual(expect.arrayContaining(['#0b1020', '#16204a']))
  })

  it('is one flat color for Solid', () => {
    const calls = draw(frameAt(withNotes([], { background: 'solid' }), 0))
    expect(keyFills(calls)).toContain('#10162e')
    expect(stops('solid')).not.toContain('#0b1020')
  })
})

type Line = { from: unknown[]; to: unknown[]; style: unknown; width: unknown; alpha: unknown }
/** Every stroked segment, with the pen it was drawn with. */
const strokedLines = (calls: RecordedCall[]): Line[] => {
  const lines: Line[] = []
  let pending: Array<Pick<Line, 'from' | 'to'>> = []
  let from: unknown[] = []
  const pen: Record<string, unknown> = { globalAlpha: 1 }
  for (const c of calls) {
    if (c.op.startsWith('set:')) pen[c.op.slice(4)] = c.args[0]
    if (c.op === 'beginPath') pending = []
    if (c.op === 'moveTo') from = c.args
    if (c.op === 'lineTo') pending.push({ from, to: c.args })
    if (c.op === 'stroke') {
      for (const p of pending) {
        lines.push({
          ...p,
          style: pen['strokeStyle'],
          width: pen['lineWidth'],
          alpha: pen['globalAlpha'],
        })
      }
    }
  }
  return lines
}
const vertical = (lines: Line[]): Line[] => lines.filter((l) => l.from[0] === l.to[0])
const horizontal = (lines: Line[]): Line[] => lines.filter((l) => l.from[1] === l.to[1])

describe('guide lines', () => {
  const lines = (project: Project, tick: number): Line[] =>
    strokedLines(draw(frameAt(project, tick)))

  it('mark every B|C and E|F boundary, 1px in the beat color', () => {
    const drawn = vertical(lines(withNotes([]), 0))
    // The 88 keys, A0 to C8, hold 8 Cs and 7 Fs.
    expect(drawn).toHaveLength(15)
    for (const l of drawn) expect(l).toMatchObject({ style: colors['grid.beat'], width: 1 })
    const xs = drawn.map((l) => l.from[0] as number)
    for (const pitch of [60, 65]) {
      const at = layout.pitch.span(pitch).start
      expect(xs.some((x) => Math.abs(x - at) <= 1)).toBe(true)
    }
  })

  it('mark every visible downbeat, and none before the piece starts', () => {
    // 6 beats on screen: from beat 1, measures 1 and 2 start on it.
    expect(horizontal(lines(withNotes([]), 0))).toHaveLength(2)
    expect(horizontal(lines(withNotes([]), 960))).toHaveLength(1)
    expect(horizontal(lines(withNotes([]), -2880))).toHaveLength(0)
    const [first] = horizontal(lines(withNotes([]), -1440))
    // Halfway up the screen, one half of the fall time away.
    expect(Math.abs((first?.from[1] as number) - layout.noteArea.height / 2)).toBeLessThanOrEqual(1)
  })

  it('are left out when turned off', () => {
    expect(lines(withNotes([], { guideLines: false }), 0)).toEqual([])
  })

  it('fade in as the title card fades out', () => {
    const project = withNotes([note({})], { titleCard: true })
    const { startTick, leadInTick } = showcaseTimeline(project)
    expect(lines(project, startTick)).toEqual([])
    // Halfway through the 0.6 s fade.
    for (const l of lines(project, startTick + 3.3 * 960)) expect(l.alpha).toBeCloseTo(0.5, 6)
    expect(lines(project, startTick + 3.3 * 960)).toHaveLength(15)
    for (const l of lines(project, leadInTick)) expect(l.alpha).toBe(1)
  })
})

describe('hand side bars', () => {
  it('sit on the hand’s side of each note, and only when turned on', () => {
    // Tall enough lanes for a bar: 61 keys.
    const wide = layoutCanvas('falling', { width: 1040, height: 800 }, LAYOUT_RANGES[61])
    const notes = [
      note({ id: 'l', pitch: 48, hand: 'left' }),
      note({ id: 'r', pitch: 72, hand: 'right' }),
      note({ id: 'u', pitch: 60, hand: null }),
    ]
    const rects = (handBars: boolean): number[][] =>
      noteRects(draw({ ...frameAt(withNotes(notes, { handBars }), 0), layout: wide }))
    expect(rects(false)).toHaveLength(3)
    const bars = rects(true).filter((r) => r[2] === 3)
    const lane = (pitch: number) => wide.pitch.span(pitch)
    expect(bars.map((r) => r[0])).toHaveLength(2)
    expect(bars.some((r) => Math.abs((r[0] ?? 0) - (lane(48).start + 2)) < 1e-6)).toBe(true)
    expect(bars.some((r) => Math.abs((r[0] ?? 0) - (lane(72).end - 5)) < 1e-6)).toBe(true)
  })
})

describe('note names in a frame', () => {
  it('are drawn when turned on', () => {
    const wide = layoutCanvas('falling', { width: 1920, height: 1080 }, LAYOUT_RANGES[88])
    const frame = frameAt(withNotes([note({})], { noteNames: true }), 0)
    const texts = draw({ ...frame, layout: wide }).filter((c) => c.op === 'fillText')
    expect(texts.map((c) => c.args[0])).toEqual(['C'])
  })
})

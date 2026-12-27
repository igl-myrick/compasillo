import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LAYOUT_RANGES } from '@shared/constants'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { KeyChange, Note } from '../../model/types'
import { GLYPH_PATHS } from '../glyphs'
import type { ShowcaseFrame } from '../renderer'
import { showcaseTimeline } from '../showcase-timeline'
import {
  createRecordingContext,
  FakePath2D,
  type RecordingContext,
} from '../testing/recording-context'
import { buildTheme } from '../tokens'
import { noteRect } from '../transform'
import { layoutCanvas, viewParams } from '../viewport'
import { drawNoteNames, noteNameSize } from './draw-note-names'

beforeEach(() => {
  vi.stubGlobal('Path2D', FakePath2D)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const { colors } = buildTheme()
const note = (over: Partial<Note>): Note => ({
  id: 'a',
  pitch: 61,
  startTick: 0,
  durationTicks: 480,
  velocity: 80,
  hand: 'right',
  ...over,
})
const frameFor = (
  notes: Note[],
  options: { keys?: KeyChange[]; width?: number; handBars?: boolean } = {},
): ShowcaseFrame => {
  const base = createProject({}, sequentialIds('p'))
  const project = {
    ...base,
    keyChanges: options.keys ?? base.keyChanges,
    tracks: base.tracks.map((t) => ({ ...t, notes })),
    showcase: { ...base.showcase, noteNames: true, handBars: options.handBars ?? false },
  }
  return {
    project,
    layout: layoutCanvas(
      'falling',
      { width: options.width ?? 1920, height: 1080 },
      LAYOUT_RANGES[88],
    ),
    theme: buildTheme(),
    tick: 0,
    timeline: showcaseTimeline(project),
  }
}
const viewOf = (frame: ShowcaseFrame) =>
  viewParams(
    {
      orientation: 'falling',
      pxPerTick: frame.layout.noteArea.height / frame.timeline.fallTicks,
      scrollTick: frame.tick,
      pitchScrollPx: 0,
    },
    frame.layout,
  )
const draw = (frame: ShowcaseFrame, ctx = createRecordingContext()): RecordingContext => {
  drawNoteNames(ctx, frame, viewOf(frame))
  return ctx
}
const texts = (ctx: RecordingContext): unknown[][] =>
  ctx.calls.filter((c) => c.op === 'fillText').map((c) => c.args)
const glyphs = (ctx: RecordingContext): string[] =>
  ctx.calls.flatMap((c) =>
    c.op === 'fill' && c.args[0] instanceof FakePath2D ? [c.args[0].d] : [],
  )

describe('noteNameSize', () => {
  it('follows the lane, up to 28px', () => {
    expect(noteNameSize(20)).toBeCloseTo(12.4, 6)
    expect(noteNameSize(100)).toBe(28)
  })
})

describe('drawNoteNames', () => {
  it('spells from the key in force at the note’s start, with the accidental as a path', () => {
    const keys: KeyChange[] = [
      { tick: 0, tonic: 'Ab', mode: 'major' },
      { tick: 960, tonic: 'D', mode: 'major' },
    ]
    const flat = draw(frameFor([note({})], { keys }))
    expect(texts(flat).map((t) => t[0])).toEqual(['D'])
    expect(glyphs(flat)).toEqual([GLYPH_PATHS.flat])
    // Held over from the first key: still spelled as it was when it started.
    const held = draw({ ...frameFor([note({ durationTicks: 1920 })], { keys }), tick: 1000 })
    expect(glyphs(held)).toEqual([GLYPH_PATHS.flat])
    const sharp = draw(frameFor([note({ startTick: 960 })], { keys }))
    expect(texts(sharp).map((t) => t[0])).toEqual(['C'])
    expect(glyphs(sharp)).toEqual([GLYPH_PATHS.sharp])
  })

  it('writes in the hand’s ink, inside the note near its bottom edge', () => {
    const frame = frameFor([note({ pitch: 60, hand: 'left' })])
    const ctx = draw(frame)
    expect(ctx.calls).toContainEqual({ op: 'set:fillStyle', args: [colors['hand.left.ink']] })
    const r = noteRect(viewOf(frame), note({ pitch: 60 }))
    const [name, x, y] = texts(ctx)[0] as [string, number, number]
    // One letter and no octave, 6px wide in the test context, centered.
    expect(name).toBe('C')
    expect(x + 3).toBeCloseTo(r.x + r.width / 2, 6)
    expect(y).toBeLessThan(r.y + r.height)
    expect(y).toBeGreaterThan(r.y + r.height - noteNameSize(r.width))
  })

  it('leaves out names on notes shorter than 1.6 times the text', () => {
    const frame = frameFor([])
    const size = noteNameSize(frame.layout.pitch.span(60).end - frame.layout.pitch.span(60).start)
    const ticksFor = (px: number) => (px * frame.timeline.fallTicks) / frame.layout.noteArea.height
    const drawn = (px: number) =>
      texts(draw(frameFor([note({ pitch: 60, durationTicks: ticksFor(px) })])))
    expect(drawn(1.55 * size)).toEqual([])
    expect(drawn(1.65 * size)).toHaveLength(1)
  })

  it('leaves out every name when the lanes are too narrow to read them', () => {
    expect(texts(draw(frameFor([note({ pitch: 60 })], { width: 900 })))).toEqual([])
  })

  it('scales a name wider than its lane to fit', () => {
    const wide = createRecordingContext()
    wide.measureText = (text) => ({ width: text.length * 40 }) as TextMetrics
    const frame = frameFor([note({ pitch: 60 })])
    draw(frame, wide)
    const scale = wide.calls.find((c) => c.op === 'scale')?.args[0] as number
    const lane = noteRect(viewOf(frame), note({ pitch: 60 })).width
    expect(40 * scale).toBeLessThan(lane)
    expect(40 * scale).toBeGreaterThan(lane * 0.7)
  })

  it('keeps clear of the hand side bar', () => {
    const plain = texts(draw(frameFor([note({ pitch: 60 })])))[0]?.[1] as number
    const at = (hand: Note['hand']) =>
      texts(draw(frameFor([note({ pitch: 60, hand })], { handBars: true })))[0]?.[1] as number
    expect(at('left')).toBeGreaterThan(plain)
    expect(at('right')).toBeLessThan(plain)
    expect(at(null)).toBe(plain)
  })
})

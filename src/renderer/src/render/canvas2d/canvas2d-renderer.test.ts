import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LAYOUT_RANGES } from '@shared/constants'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import { EMPTY_OVERLAY } from '../overlay'
import { planKeyboard } from '../keyboard-keys'
import { tabOutline, tabRect } from '../markers'
import type { FrameInput } from '../renderer'
import {
  createRecordingContext,
  FakePath2D,
  type RecordingContext,
} from '../testing/recording-context'
import { buildTheme } from '../tokens'
import { layoutCanvas, viewParams, type ViewState } from '../viewport'
import { createCanvas2DRenderer } from './canvas2d-renderer'

const setup = (orientation: 'falling' | 'roll', size: { width: number; height: number }) => {
  const ctx = createRecordingContext()
  const canvas = { width: 0, height: 0, getContext: () => ctx }
  const renderer = createCanvas2DRenderer(canvas)
  const project = createProject({}, sequentialIds('t'))
  const layout = layoutCanvas(orientation, size, LAYOUT_RANGES[88])
  const frame = (over: Partial<ViewState> = {}): FrameInput => ({
    project,
    layout,
    grid: 'eighth',
    newNoteTicks: 240,
    handBars: false,
    playheadTick: null,
    theme: buildTheme(),
    overlay: EMPTY_OVERLAY,
    view: viewParams(
      { orientation, pxPerTick: 0.1, scrollTick: 0, pitchScrollPx: 0, ...over },
      layout,
    ),
  })
  return { ctx, canvas, renderer, frame, layout }
}

const ops = (ctx: RecordingContext, op: string) => ctx.calls.filter((c) => c.op === op)
/** Text drawn in the faint measure-number color (change labels use their own). */
const measureNumbers = (ctx: RecordingContext): unknown[] => {
  const faint = buildTheme().colors['text.faint']
  let fill: unknown
  const numbers: unknown[] = []
  for (const c of ctx.calls) {
    if (c.op === 'set:fillStyle') fill = c.args[0]
    if (c.op === 'fillText' && fill === faint) numbers.push(c.args[0])
  }
  return numbers
}

beforeEach(() => {
  vi.stubGlobal('Path2D', FakePath2D)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Canvas 2D renderer', () => {
  it('sizes the backing store for the device pixel ratio', () => {
    const { ctx, canvas, renderer, frame } = setup('falling', { width: 1040, height: 800 })
    renderer.resize({ width: 1040, height: 800 }, 2)
    expect([canvas.width, canvas.height]).toEqual([2080, 1600])
    renderer.draw(frame())
    expect(ctx.calls[0]).toEqual({ op: 'setTransform', args: [2, 0, 0, 2, 0, 0] })
    renderer.resize({ width: 1040, height: 800 }, 1.5)
    expect([canvas.width, canvas.height]).toEqual([1560, 1200])
  })

  it('leaves the backing store alone when its size is unchanged', () => {
    // Assigning width or height clears the canvas, even to the same value.
    const ctx = createRecordingContext()
    let writes = 0
    let width = 0
    let height = 0
    const canvas = {
      get width() {
        return width
      },
      set width(v: number) {
        writes++
        width = v
      },
      get height() {
        return height
      },
      set height(v: number) {
        writes++
        height = v
      },
      getContext: () => ctx,
    }
    const renderer = createCanvas2DRenderer(canvas)
    renderer.resize({ width: 1040, height: 800 }, 2)
    expect(writes).toBe(2)
    renderer.resize({ width: 1040, height: 800 }, 2)
    expect(writes).toBe(2)
  })

  it('numbers only the visible measures', () => {
    const { ctx, renderer, frame } = setup('falling', { width: 1040, height: 800 })
    renderer.resize({ width: 1040, height: 800 }, 1)
    renderer.draw(frame())
    expect(measureNumbers(ctx)).toEqual(['1', '2', '3', '4'])
  })

  it('numbers from where the view is scrolled to', () => {
    const { ctx, renderer, frame } = setup('falling', { width: 1040, height: 800 })
    renderer.resize({ width: 1040, height: 800 }, 1)
    renderer.draw(frame({ scrollTick: 19200 }))
    expect(measureNumbers(ctx)[0]).toBe('11')
  })

  it('keeps every measure number clear of its add tab, measure 1 included', () => {
    for (const orientation of ['falling', 'roll'] as const) {
      const { ctx, renderer, frame } = setup(orientation, { width: 1000, height: 600 })
      renderer.resize({ width: 1000, height: 600 }, 1)
      const f = frame()
      renderer.draw(f)
      for (const [text, tick] of [
        ['1', 0],
        ['2', 1920],
      ] as const) {
        const call = ctx.calls.find((c) => c.op === 'fillText' && c.args[0] === text)
        const tab = tabRect(f.view, tick)
        // Text is drawn after translating to the note area; tabs are in its coordinates.
        const [, x, y] = call?.args as [string, number, number]
        if (orientation === 'roll') expect(x).toBeGreaterThanOrEqual(tab.x + tab.width)
        else expect(y).toBeLessThanOrEqual(tab.y)
      }
    }
  })

  it('draws grid lines only inside the note area', () => {
    const { ctx, renderer, frame } = setup('falling', { width: 1040, height: 800 })
    renderer.resize({ width: 1040, height: 800 }, 1)
    const f = frame()
    renderer.draw(f)
    // Measure 1's tab runs past the edge on purpose and is clipped there.
    const tab = new Set(tabOutline(f.view, 0).map((q) => `${String(q.x)},${String(q.y)}`))
    const points = [...ops(ctx, 'moveTo'), ...ops(ctx, 'lineTo')].filter(
      (c) => !tab.has(`${String(c.args[0])},${String(c.args[1])}`),
    )
    expect(points.length).toBeGreaterThan(0)
    for (const p of points) {
      expect(p.args[1]).toBeGreaterThanOrEqual(0)
      expect(p.args[1]).toBeLessThanOrEqual(700)
    }
  })

  it('draws the note area from its own corner in the piano roll', () => {
    const { ctx, renderer, frame } = setup('roll', { width: 1000, height: 600 })
    renderer.resize({ width: 1000, height: 600 }, 1)
    renderer.draw(frame())
    const translate = ctx.calls.findIndex((c) => c.op === 'translate')
    const firstLine = ctx.calls.findIndex((c) => c.op === 'moveTo')
    expect(ctx.calls[translate]?.args).toEqual([72, 0])
    expect(translate).toBeLessThan(firstLine)
    // Measure 1 carries a change label, so the first plain line is measure 2 at 192px.
    const x = ctx.calls[firstLine]?.args[0] as number
    expect(x).toBeGreaterThanOrEqual(192)
    expect(x).toBeLessThan(193)
  })

  it('extends the white keys behind the black keys in the piano roll', () => {
    const { ctx, renderer, frame } = setup('roll', { width: 1000, height: 600 })
    renderer.resize({ width: 1000, height: 600 }, 1)
    renderer.draw(frame())
    const fill = ctx.calls.findIndex(
      (c) => c.op === 'fillRect' && JSON.stringify(c.args) === JSON.stringify([0, 0, 72, 600]),
    )
    const style = ctx.calls.slice(0, fill).findLast((c) => c.op === 'set:fillStyle')
    expect(style?.args[0]).toBe(buildTheme().colors['key.white'])
  })

  it.each([
    [60, 'key.whiteHeld'],
    [61, 'key.blackHeld'],
  ] as const)('shades a held key (%i) and no other', (pitch, token) => {
    const { ctx, renderer, frame, layout } = setup('falling', { width: 1040, height: 800 })
    const input = frame()
    const color = buildTheme().colors[token]
    const shaded = (): unknown[][] => {
      let fill: unknown
      const rects: unknown[][] = []
      for (const c of ctx.calls) {
        if (c.op === 'set:fillStyle') fill = c.args[0]
        if (c.op === 'fillRect' && fill === color) rects.push(c.args)
      }
      return rects
    }
    renderer.draw(input)
    expect(shaded()).toEqual([])
    renderer.draw({ ...input, overlay: { ...EMPTY_OVERLAY, heldKey: pitch } })
    const rect = planKeyboard(input.view, layout).find((k) => k.pitch === pitch)?.rect
    expect(shaded()).toEqual([[rect?.x, rect?.y, rect?.width, rect?.height]])
  })

  it('draws every key of the keyboard', () => {
    const { ctx, renderer, frame, layout } = setup('falling', { width: 1040, height: 800 })
    renderer.resize({ width: 1040, height: 800 }, 1)
    const f = frame()
    renderer.draw(f)
    const rects = ops(ctx, 'fillRect').map((c) => JSON.stringify(c.args))
    const keys = planKeyboard(f.view, layout)
    expect(keys.filter((k) => k.black)).toHaveLength(36)
    expect(keys.filter((k) => !k.black)).toHaveLength(52)
    for (const k of keys) {
      const { x, y, width, height } = k.rect
      expect(rects).toContain(JSON.stringify([x, y, width, height]))
    }
  })
})

describe('the playhead', () => {
  const size = { width: 1040, height: 800 }
  const { playhead: bright, 'playhead.quiet': quiet } = buildTheme().colors
  const paints = (ctx: RecordingContext): number[] =>
    ctx.calls.flatMap((c, i) =>
      (c.op === 'set:fillStyle' || c.op === 'set:strokeStyle') &&
      (c.args[0] === bright || c.args[0] === quiet)
        ? [i]
        : [],
    )
  /** The colors it is painted in: the line's, then the cap's. */
  const colors = (
    orientation: 'falling' | 'roll',
    playheadTick: number | null,
    playhead: 'idle' | 'near' | 'dragging' = 'idle',
    scrollTick = 0,
  ): unknown[] => {
    const { ctx, renderer, frame } = setup(orientation, size)
    renderer.resize(size, 1)
    renderer.draw({
      ...frame({ scrollTick }),
      playheadTick,
      overlay: { ...EMPTY_OVERLAY, playhead },
    })
    return paints(ctx).map((i) => ctx.calls[i]?.args[0])
  }

  it('is a quiet line over the notes', () => {
    const { ctx, renderer, frame } = setup('falling', size)
    renderer.resize(size, 1)
    const base = frame()
    const track = base.project.tracks[0]
    if (!track) throw new Error('no track')
    track.notes = [
      { id: 'a', pitch: 60, startTick: 0, durationTicks: 480, velocity: 80, hand: 'left' },
    ]
    renderer.draw({ ...base, playheadTick: 480 })
    const [first] = paints(ctx)
    const lastNote = ctx.calls.findLastIndex((c) => c.op === 'roundRect')
    expect(lastNote).toBeGreaterThan(-1)
    expect(first).toBeGreaterThan(lastNote)
    expect(colors('falling', 480)).toEqual([quiet])
    expect(colors('roll', 480)).toEqual([quiet])
  })

  it('isn’t drawn at the keyboard in falling, but is in the roll', () => {
    expect(colors('falling', 960, 'idle', 960)).toEqual([])
    expect(colors('roll', 960, 'idle', 960)).toEqual([quiet])
  })

  it('shows its cap when the pointer is near, also at the keyboard', () => {
    expect(colors('falling', 960, 'near', 960)).toEqual([bright])
    expect(colors('roll', 480, 'near')).toEqual([quiet, bright])
  })

  it('is bright while dragged, also at the keyboard', () => {
    expect(colors('falling', 960, 'dragging', 960)).toEqual([bright, bright])
    expect(colors('roll', 480, 'dragging')).toEqual([bright, bright])
  })

  it('isn’t drawn when there is none or it is off screen', () => {
    expect(colors('roll', null)).toEqual([])
    expect(colors('roll', 480, 'near', 960)).toEqual([])
  })
})

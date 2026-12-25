import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LAYOUT_RANGES } from '@shared/constants'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Project } from '../../model/types'
import { tabOutline } from '../markers'
import { EMPTY_OVERLAY, type EditorOverlay } from '../overlay'
import type { FrameInput } from '../renderer'
import {
  createRecordingContext,
  FakePath2D,
  type RecordingContext,
} from '../testing/recording-context'
import { buildTheme } from '../tokens'
import { layoutCanvas, viewParams } from '../viewport'
import { drawMarkers, labelBox } from './draw-markers'

beforeEach(() => {
  vi.stubGlobal('Path2D', FakePath2D)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const frameFor = (
  project: Project,
  orientation: 'falling' | 'roll' = 'falling',
  overlay: Partial<EditorOverlay> = {},
): FrameInput => {
  const layout = layoutCanvas(orientation, { width: 1040, height: 800 }, LAYOUT_RANGES[88])
  return {
    project,
    layout,
    grid: 'eighth',
    newNoteTicks: 240,
    handBars: false,
    playheadTick: null,
    theme: buildTheme(),
    overlay: { ...EMPTY_OVERLAY, ...overlay },
    view: viewParams({ orientation, pxPerTick: 0.1, scrollTick: 0, pitchScrollPx: 0 }, layout),
  }
}

const withKeyChange = () => {
  const p = createProject({}, sequentialIds('t'))
  p.keyChanges.push({ tick: 3840, tonic: 'C#', mode: 'minor' })
  return p
}

const ops = (ctx: RecordingContext, op: string) => ctx.calls.filter((c) => c.op === op)

/** The globalAlpha in force where a tab's outline starts. */
const alphaAtTab = (ctx: RecordingContext, frame: FrameInput, tick: number): unknown => {
  const start = tabOutline(frame.view, tick)[0]
  const i = ctx.calls.findIndex(
    (c) => c.op === 'moveTo' && c.args[0] === start?.x && c.args[1] === start?.y,
  )
  expect(i).toBeGreaterThanOrEqual(0)
  return ctx.calls.slice(0, i).findLast((c) => c.op === 'set:globalAlpha')?.args[0]
}

describe('drawMarkers', () => {
  it('writes the label text', () => {
    const ctx = createRecordingContext()
    drawMarkers(ctx, frameFor(withKeyChange()))
    const texts = ops(ctx, 'fillText').map((c) => c.args[0])
    expect(texts).toContain('C')
    expect(texts).toContain('m')
    // Measure 1's tempo is drawn as a glyph, then its value.
    expect(texts).toContain('=120')
    expect(ops(ctx, 'fill').some((c) => c.args[0] instanceof FakePath2D)).toBe(true)
  })

  it('draws tabs at 45% until hovered', () => {
    const ctx = createRecordingContext()
    const frame = frameFor(withKeyChange())
    drawMarkers(ctx, frame)
    expect(alphaAtTab(ctx, frame, 1920)).toBe(0.45)

    const hovered = createRecordingContext()
    const hoverFrame = frameFor(withKeyChange(), 'falling', { hoverTab: 2 })
    drawMarkers(hovered, hoverFrame)
    expect(alphaAtTab(hovered, hoverFrame, 1920)).toBe(1)
    expect(alphaAtTab(hovered, hoverFrame, 3840)).toBe(0.45)
  })

  it('breaks a labeled line around its label', () => {
    for (const orientation of ['falling', 'roll'] as const) {
      const ctx = createRecordingContext()
      const frame = frameFor(withKeyChange(), orientation)
      drawMarkers(ctx, frame)
      const box = labelBox(ctx, frame, { tick: 3840, measure: 3, parts: [{ text: 'C♯m' }] })
      // No line segment passes through the middle of the label.
      const cx = box.x + box.width / 2
      const cy = box.y + box.height / 2
      const segments = ops(ctx, 'moveTo').map((m, i) => [m.args, ops(ctx, 'lineTo')[i]?.args])
      for (const [from, to] of segments) {
        const [x1, y1] = from as [number, number]
        const [x2, y2] = to as [number, number]
        const crosses =
          Math.min(x1, x2) <= cx &&
          cx <= Math.max(x1, x2) &&
          Math.min(y1, y2) <= cy &&
          cy <= Math.max(y1, y2)
        expect(crosses).toBe(false)
      }
    }
  })

  it('draws a hollow notch for a mid-measure tempo', () => {
    const p = createProject({}, sequentialIds('t'))
    p.tempoChanges.push({ tick: 2400, bpm: 92 })
    const ctx = createRecordingContext()
    drawMarkers(ctx, frameFor(p))
    expect(ops(ctx, 'strokeRect')).toHaveLength(1)
  })
})

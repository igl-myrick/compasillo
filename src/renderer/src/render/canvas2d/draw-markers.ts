// Change labels, add tabs and mid-measure tempo notches (UI_SPEC §6.4), drawn in
// note-area coordinates after the grid and before the notes, so notes cross them.
import {
  labelRect,
  lineDirection,
  notchRect,
  planMarkers,
  tabOutline,
  type LabelPart,
  type MarkerLabel,
  type MarkerPlan,
} from '../markers'
import type { DrawContext, FrameInput } from '../renderer'
import { FONT_FAMILY, TYPE_SCALE } from '../tokens'
import { tickLine, visibleTickRange, type Rect } from '../transform'
import { drawParts, partsWidth } from './text-parts'

const TAB_ALPHA = 0.45
const NOTCH_WIDTH = 2
/** Room left in the line on each side of a label. */
const GAP_PAD = 6
const GLYPH_SCALE = 0.62
/** From the box's middle down to the text baseline, for 11px Manrope. */
const BASELINE_DROP = 4

const LABEL_FONT = `500 ${String(TYPE_SCALE.label)}px ${FONT_FAMILY}`

export const labelWidth = (ctx: DrawContext, parts: readonly LabelPart[]): number => {
  ctx.font = LABEL_FONT
  return partsWidth(ctx, parts, GLYPH_SCALE)
}

/** The label's drawn box, so hit-testing matches what's on screen. */
export const labelBox = (ctx: DrawContext, frame: FrameInput, label: MarkerLabel): Rect =>
  labelRect(frame.view, label.tick, labelWidth(ctx, label.parts))

/** Keeps a 1px line on a pixel center and inside the area, like the grid's lines. */
const crisp = (c: number, extent: number): number =>
  Math.min(Math.max(Math.round(c - 0.5) + 0.5, 0.5), extent - 0.5)

const drawLabeledLine = (ctx: DrawContext, frame: FrameInput, box: Rect, tick: number): void => {
  const { width, height } = frame.view.viewport
  // Downbeat lines run along one screen axis; `s` is the distance along it.
  const line = tickLine(frame.view, tick)
  const horizontal = lineDirection(line).y === 0
  const across = horizontal ? crisp(line.from.y, height) : crisp(line.from.x, width)
  const at = (s: number) => (horizontal ? { x: s, y: across } : { x: across, y: s })
  const end = horizontal ? width : height
  const mid = horizontal ? box.x + box.width / 2 : box.y + box.height / 2
  const half = (horizontal ? box.width : box.height) / 2 + GAP_PAD
  const segments: [number, number][] = [
    [0, mid - half],
    [mid + half, end],
  ]
  ctx.lineWidth = 1
  ctx.beginPath()
  for (const [a, b] of segments) {
    if (b <= a) continue
    const p = at(a)
    const q = at(b)
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(q.x, q.y)
  }
  ctx.stroke()
}

export const drawMarkers = (
  ctx: DrawContext,
  frame: FrameInput,
  plan: MarkerPlan = planMarkers(frame.project, visibleTickRange(frame.view)),
): void => {
  const { colors } = frame.theme

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  for (const label of plan.labels) {
    const box = labelBox(ctx, frame, label)
    ctx.strokeStyle = colors['grid.downbeatChanged']
    drawLabeledLine(ctx, frame, box, label.tick)
    ctx.fillStyle = colors['label.change']
    drawParts(ctx, label.parts, box.x, box.y + box.height / 2 + BASELINE_DROP, GLYPH_SCALE)
  }

  ctx.strokeStyle = colors['label.change']
  ctx.lineWidth = NOTCH_WIDTH
  for (const notch of plan.notches) {
    const r = notchRect(frame.view, notch.tick)
    // Stroked inside its rect, so the outline is the rect's size.
    const inset = NOTCH_WIDTH / 2
    ctx.strokeRect(r.x + inset, r.y + inset, r.width - NOTCH_WIDTH, r.height - NOTCH_WIDTH)
  }

  ctx.fillStyle = colors.accent
  for (const tab of plan.tabs) {
    const [first, ...rest] = tabOutline(frame.view, tab.tick)
    if (!first) continue
    ctx.globalAlpha = frame.overlay.hoverTab === tab.measure ? 1 : TAB_ALPHA
    ctx.beginPath()
    ctx.moveTo(first.x, first.y)
    for (const p of rest) ctx.lineTo(p.x, p.y)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

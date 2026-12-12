// Change labels, add tabs and mid-measure tempo notches (UI_SPEC §6.4), drawn in
// note-area coordinates after the grid and before the notes, so notes cross them.
import { DOT_ADVANCE, DOT_PATH, GLYPH_ADVANCE, GLYPH_PATHS } from '../glyphs'
import {
  labelRect,
  lineDirection,
  markerLine,
  notchRect,
  planMarkers,
  tabOutline,
  type LabelPart,
  type MarkerLabel,
  type MarkerPlan,
} from '../markers'
import type { DrawContext, FrameInput } from '../renderer'
import { FONT_FAMILY, TYPE_SCALE } from '../tokens'
import { visibleTickRange, type Rect } from '../transform'

const TAB_ALPHA = 0.45
const NOTCH_WIDTH = 2
/** Room left in the line on each side of a label. */
const GAP_PAD = 6
/** Glyph paths sit in a 24-unit box; a note head reaches down to about y 21. */
const GLYPH_SCALE = 0.62
const GLYPH_BASELINE = 21
/** From the box's middle down to the text baseline, for 11px Manrope. */
const BASELINE_DROP = 4

const LABEL_FONT = `500 ${String(TYPE_SCALE.label)}px ${FONT_FAMILY}`

const paths = new Map<string, Path2D>()
const pathFor = (d: string): Path2D => {
  let path = paths.get(d)
  if (!path) {
    path = new Path2D(d)
    paths.set(d, path)
  }
  return path
}

const partWidth = (ctx: DrawContext, part: LabelPart): number => {
  if ('text' in part) return ctx.measureText(part.text).width
  if ('glyph' in part) return GLYPH_ADVANCE[part.glyph] * GLYPH_SCALE
  const dot = part.noteValue.dotted ? DOT_ADVANCE : 0
  return (GLYPH_ADVANCE[part.noteValue.glyph] + dot) * GLYPH_SCALE
}

export const labelWidth = (ctx: DrawContext, parts: readonly LabelPart[]): number => {
  ctx.font = LABEL_FONT
  return parts.reduce((sum, p) => sum + partWidth(ctx, p), 0)
}

/** The label's drawn box, so hit-testing matches what's on screen. */
export const labelBox = (ctx: DrawContext, frame: FrameInput, label: MarkerLabel): Rect =>
  labelRect(frame.view, label.tick, labelWidth(ctx, label.parts))

const fillGlyph = (ctx: DrawContext, d: string, x: number, baseline: number): void => {
  ctx.save()
  ctx.translate(x, baseline - GLYPH_BASELINE * GLYPH_SCALE)
  ctx.scale(GLYPH_SCALE, GLYPH_SCALE)
  ctx.fill(pathFor(d))
  ctx.restore()
}

const drawLabelText = (ctx: DrawContext, box: Rect, parts: readonly LabelPart[]): void => {
  const baseline = box.y + box.height / 2 + BASELINE_DROP
  let x = box.x
  for (const part of parts) {
    if ('text' in part) {
      ctx.fillText(part.text, x, baseline)
    } else if ('glyph' in part) {
      fillGlyph(ctx, GLYPH_PATHS[part.glyph], x, baseline)
    } else {
      const { glyph, dotted } = part.noteValue
      fillGlyph(ctx, GLYPH_PATHS[glyph], x, baseline)
      if (dotted) fillGlyph(ctx, DOT_PATH, x + GLYPH_ADVANCE[glyph] * GLYPH_SCALE, baseline)
    }
    x += partWidth(ctx, part)
  }
}

/** Keeps a 1px line on a pixel center and inside the area, like the grid's lines. */
const crisp = (c: number, extent: number): number =>
  Math.min(Math.max(Math.round(c - 0.5) + 0.5, 0.5), extent - 0.5)

const drawLabeledLine = (ctx: DrawContext, frame: FrameInput, box: Rect, tick: number): void => {
  const { width, height } = frame.view.viewport
  // Downbeat lines run along one screen axis; `s` is the distance along it.
  const line = markerLine(frame.view, tick)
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
    drawLabelText(ctx, box, label.parts)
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

// Canvas 2D implementation of the Renderer. Everything it needs arrives in the
// FrameInput; it never reads CSS or the DOM, so it runs against a recording context.
import { drawMarkers, labelWidth } from './draw-markers'
import { drawNotes } from './draw-notes'
import { planGridLines, type GridLine } from '../grid-lines'
import { planKeyboard } from '../keyboard-keys'
import { planMarkers, tabRect, type MarkerPlan } from '../markers'
import { isBlackKey } from '../pitch-axis'
import {
  atKeyboard,
  PLAYHEAD_WIDTH,
  playheadCap,
  playheadLine,
  QUIET_PLAYHEAD_WIDTH,
} from '../playhead'
import type { CanvasLike, DrawContext, FrameInput, Renderer } from '../renderer'
import { FONT_FAMILY, TYPE_SCALE } from '../tokens'
import { visibleTickRange, type ViewParams } from '../transform'

const LABEL_INSET = 4
const ROLL_LABEL_TOP = 12
/** Measure numbers sit just past the add tab, across the line from it. */
const NUMBER_GAP = 3

type Size = { width: number; height: number }

/** Distance from the time axis's origin edge, in CSS px. */
const timePx = (view: ViewParams, tick: number): number =>
  (tick - view.scrollTick) * view.time.pxPerTick

/**
 * Centers a 1 CSS px line on whole device pixels so it stays crisp, and keeps it
 * fully inside [0, extent] so a line on the edge is not half clipped.
 */
const snapLine = (c: number, dpr: number, extent: number): { at: number; width: number } => {
  const devWidth = Math.max(1, Math.round(dpr))
  const half = devWidth / 2
  const centerDev = Math.round(c * dpr - half) + half
  const clamped = Math.min(Math.max(centerDev, half), extent * dpr - half)
  return { at: clamped / dpr, width: devWidth / dpr }
}

const drawBackground = (ctx: DrawContext, frame: FrameInput, size: Size): void => {
  const { colors } = frame.theme
  // The gradient runs along the time axis: away from the keyboard in both views.
  const gradient =
    frame.view.orientation === 'falling'
      ? ctx.createLinearGradient(0, 0, 0, size.height)
      : ctx.createLinearGradient(0, 0, size.width, 0)
  gradient.addColorStop(0, colors['bg.gradientTop'])
  gradient.addColorStop(1, colors['bg.gradientBottom'])
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size.width, size.height)
}

const drawBlackKeyLanes = (ctx: DrawContext, frame: FrameInput, size: Size): void => {
  const { view, layout } = frame
  ctx.fillStyle = frame.theme.colors['grid.blackKeyLane']
  for (let pitch = layout.pitch.low; pitch <= layout.pitch.high; pitch++) {
    if (!isBlackKey(pitch)) continue
    const span = layout.pitch.span(pitch)
    const lo = span.start - view.pitchScrollPx
    const hi = span.end - view.pitchScrollPx
    if (view.orientation === 'falling') {
      if (hi <= 0 || lo >= size.width) continue
      ctx.fillRect(lo, 0, hi - lo, size.height)
    } else {
      if (hi <= 0 || lo >= size.height) continue
      ctx.fillRect(0, size.height - hi, size.width, hi - lo)
    }
  }
}

const strokeLines = (
  ctx: DrawContext,
  frame: FrameInput,
  size: Size,
  dpr: number,
  lines: readonly GridLine[],
): void => {
  if (lines.length === 0) return
  const falling = frame.view.orientation === 'falling'
  const extent = falling ? size.height : size.width
  ctx.beginPath()
  for (const line of lines) {
    const along = timePx(frame.view, line.tick)
    const snapped = snapLine(falling ? size.height - along : along, dpr, extent)
    ctx.lineWidth = snapped.width
    if (falling) {
      ctx.moveTo(0, snapped.at)
      ctx.lineTo(size.width, snapped.at)
    } else {
      ctx.moveTo(snapped.at, 0)
      ctx.lineTo(snapped.at, size.height)
    }
  }
  ctx.stroke()
}

const drawGrid = (
  ctx: DrawContext,
  frame: FrameInput,
  size: Size,
  dpr: number,
  markers: MarkerPlan,
): GridLine[] => {
  const { colors } = frame.theme
  const lines = planGridLines(
    frame.project.meterChanges,
    visibleTickRange(frame.view),
    frame.grid,
    frame.view.time.pxPerTick,
  )
  const downbeats = lines.filter((l) => l.kind === 'downbeat')
  // Lines with a change label are drawn with the label, broken around it.
  const labeled = new Set(markers.labels.map((l) => l.tick))
  const beats = lines.filter((l) => l.kind === 'beat')
  const subdivisions = lines.filter((l) => l.kind === 'subdivision')

  ctx.strokeStyle = colors['grid.downbeat']
  strokeLines(
    ctx,
    frame,
    size,
    dpr,
    downbeats.filter((l) => !labeled.has(l.tick)),
  )
  ctx.strokeStyle = colors['grid.beat']
  strokeLines(ctx, frame, size, dpr, beats)
  // Every subdivision in a frame shares one alpha, since it depends only on zoom.
  ctx.globalAlpha = subdivisions[0]?.alpha ?? 1
  strokeLines(ctx, frame, size, dpr, subdivisions)
  ctx.globalAlpha = 1
  return downbeats
}

const drawMeasureNumbers = (
  ctx: DrawContext,
  frame: FrameInput,
  size: Size,
  downbeats: readonly GridLine[],
): void => {
  ctx.fillStyle = frame.theme.colors['text.faint']
  ctx.font = `${String(TYPE_SCALE.label)}px ${FONT_FAMILY}`
  ctx.textAlign = 'left'
  const falling = frame.view.orientation === 'falling'
  ctx.textBaseline = falling ? 'bottom' : 'middle'
  for (const line of downbeats) {
    if (line.measure === undefined) continue
    // Placed from the tab's rect, which is kept inside the area, so measure 1's
    // number clears its tab too.
    const tab = tabRect(frame.view, line.tick)
    if (falling) {
      ctx.fillText(String(line.measure), LABEL_INSET, tab.y - NUMBER_GAP)
    } else {
      ctx.fillText(String(line.measure), tab.x + tab.width + NUMBER_GAP, ROLL_LABEL_TOP)
    }
  }
}

const drawPlayhead = (ctx: DrawContext, frame: FrameInput): void => {
  if (frame.playheadTick === null) return
  const line = playheadLine(frame.view, frame.playheadTick)
  if (!line) return
  const { colors } = frame.theme
  const dragging = frame.overlay.playhead === 'dragging'
  if (dragging || !atKeyboard(frame.view, frame.playheadTick)) {
    ctx.strokeStyle = dragging ? colors.playhead : colors['playhead.quiet']
    ctx.lineWidth = dragging ? PLAYHEAD_WIDTH : QUIET_PLAYHEAD_WIDTH
    ctx.beginPath()
    ctx.moveTo(line.from.x, line.from.y)
    ctx.lineTo(line.to.x, line.to.y)
    ctx.stroke()
  }
  if (frame.overlay.playhead === 'idle') return
  // The cap points along the line.
  const { x, y, width, height } = playheadCap(frame.view, frame.playheadTick)
  ctx.fillStyle = colors.playhead
  ctx.beginPath()
  ctx.moveTo(x, y)
  if (frame.view.orientation === 'falling') {
    ctx.lineTo(x + width, y + height / 2)
    ctx.lineTo(x, y + height)
  } else {
    ctx.lineTo(x + width, y)
    ctx.lineTo(x + width / 2, y + height)
  }
  ctx.fill()
}

const drawKeyboard = (ctx: DrawContext, frame: FrameInput): void => {
  const { colors } = frame.theme
  const kb = frame.layout.keyboard
  const falling = frame.view.orientation === 'falling'
  // The roll gives every pitch an equal row, so the white keys continue behind the
  // black ones: the whole keyboard starts white there.
  ctx.fillStyle = falling ? colors['key.frame'] : colors['key.white']
  ctx.fillRect(kb.x, kb.y, kb.width, kb.height)
  const keys = planKeyboard(frame.view, frame.layout)
  ctx.fillStyle = colors['key.white']
  for (const k of keys) {
    if (!k.black) ctx.fillRect(k.rect.x, k.rect.y, k.rect.width, k.rect.height)
  }
  // 1px seams in the frame color where two white keys meet.
  ctx.fillStyle = colors['key.frame']
  for (const k of keys) {
    if (falling) {
      if (!k.black && k.rect.x > kb.x) ctx.fillRect(k.rect.x, k.rect.y, 1, k.rect.height)
    } else if (k.black) {
      // The white keys either side meet halfway across the black key's row.
      const y = Math.round(k.rect.y + k.rect.height / 2)
      ctx.fillRect(kb.x, y, kb.width - k.rect.width, 1)
    } else if (!isBlackKey(k.pitch + 1)) {
      ctx.fillRect(k.rect.x, k.rect.y, k.rect.width, 1)
    }
  }
  ctx.fillStyle = colors['key.black']
  for (const k of keys) {
    if (k.black) ctx.fillRect(k.rect.x, k.rect.y, k.rect.width, k.rect.height)
  }
}

export const createCanvas2DRenderer = (canvas: CanvasLike): Renderer => {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is not available')
  const ctx: DrawContext = context
  let dpr = 1
  let cssSize: Size = { width: 0, height: 0 }

  return {
    resize: (size, ratio) => {
      dpr = Number.isFinite(ratio) && ratio > 0 ? ratio : 1
      cssSize = { width: Math.max(0, size.width), height: Math.max(0, size.height) }
      // Assigning a size clears the canvas, even an unchanged one.
      const width = Math.round(cssSize.width * dpr)
      const height = Math.round(cssSize.height * dpr)
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
    },
    draw: (frame) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, cssSize.width, cssSize.height)

      const area = frame.layout.noteArea
      const size = { width: area.width, height: area.height }
      ctx.save()
      ctx.beginPath()
      ctx.rect(area.x, area.y, area.width, area.height)
      ctx.clip()
      // View positions are relative to the note area's corner.
      ctx.translate(area.x, area.y)
      drawBackground(ctx, frame, size)
      drawBlackKeyLanes(ctx, frame, size)
      const markers = planMarkers(frame.project, visibleTickRange(frame.view))
      const downbeats = drawGrid(ctx, frame, size, dpr, markers)
      drawMeasureNumbers(ctx, frame, size, downbeats)
      drawMarkers(ctx, frame, markers)
      drawNotes(ctx, frame)
      drawPlayhead(ctx, frame)
      ctx.restore()

      drawKeyboard(ctx, frame)
    },
    measureLabel: (label) => labelWidth(ctx, label.parts),
    dispose: () => {
      // Nothing is held beyond the canvas, which its owner removes.
    },
  }
}

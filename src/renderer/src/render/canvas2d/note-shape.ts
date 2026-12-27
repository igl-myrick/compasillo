// The body of a note, drawn the same way in the Editor and in Showcase (UI_SPEC §3.4).
import type { DrawContext } from '../renderer'
import type { Theme } from '../tokens'
import type { Rect } from '../transform'

const SHEEN = { from: 'rgba(255,255,255,.18)', to: 'rgba(255,255,255,0)' }

// The bar sits inside the note with a margin of the note's own color around it, so it
// reads as a mark on the note and never as an edge or shadow (mockup: editor-states).
const HAND_BAR_WIDTH = 3
const HAND_BAR_SIDE_INSET = 2
const HAND_BAR_END_INSET = 3
const HAND_BAR_RADIUS = 1.5
const HAND_BAR_ALPHA = 0.85
/** Smaller notes skip the bar: it would cover most of the note. */
const HAND_BAR_MIN_NOTE = 10

/** One for the whole frame: it is one unit wide, and stretched over each note. */
export const createSheen = (ctx: DrawContext): CanvasGradient => {
  const gradient = ctx.createLinearGradient(0, 0, 1, 0)
  gradient.addColorStop(0, SHEEN.from)
  gradient.addColorStop(0.5, SHEEN.to)
  return gradient
}

export const fillNote = (
  ctx: DrawContext,
  r: Rect,
  radius: number,
  color: string,
  sheen: CanvasGradient,
): void => {
  if (r.width <= 0 || r.height <= 0) return
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.width, r.height, radius)
  ctx.fill()
  // The path stays where it is; only the gradient is moved and stretched.
  ctx.save()
  ctx.translate(r.x, 0)
  ctx.scale(r.width, 1)
  ctx.fillStyle = sheen
  ctx.fill()
  ctx.restore()
}

const fitsHandBar = (r: Rect): boolean =>
  r.width >= HAND_BAR_MIN_NOTE && r.height >= HAND_BAR_MIN_NOTE

/** The part of a note its hand bar leaves free, for text. */
export const besideHandBar = (r: Rect, hand: 'left' | 'right'): { x: number; width: number } => {
  const taken = fitsHandBar(r) ? HAND_BAR_SIDE_INSET + HAND_BAR_WIDTH : 0
  return { x: hand === 'left' ? r.x + taken : r.x, width: r.width - taken }
}

/** Screen-left for the left hand, screen-right for the right, in both views (§6.5). */
export const drawHandBar = (
  ctx: DrawContext,
  r: Rect,
  hand: 'left' | 'right',
  colors: Theme['colors'],
): void => {
  if (!fitsHandBar(r)) return
  ctx.fillStyle = colors[`hand.${hand}.ink`]
  ctx.globalAlpha = HAND_BAR_ALPHA
  const x =
    hand === 'left'
      ? r.x + HAND_BAR_SIDE_INSET
      : r.x + r.width - HAND_BAR_SIDE_INSET - HAND_BAR_WIDTH
  ctx.beginPath()
  ctx.roundRect(
    x,
    r.y + HAND_BAR_END_INSET,
    HAND_BAR_WIDTH,
    r.height - 2 * HAND_BAR_END_INSET,
    HAND_BAR_RADIUS,
  )
  ctx.fill()
  ctx.globalAlpha = 1
}

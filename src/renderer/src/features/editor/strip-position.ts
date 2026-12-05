// Where the selection strip floats: just past the selection's later-in-time side, never
// over it. Which screen axis time runs along, and which way, is read from the
// transform itself, so nothing here names an orientation.
import { noteRect, type Rect, type ViewParams } from '../../render/transform'

type Size = { width: number; height: number }

/** Screen px between the selection and the strip. */
const GAP_PX = 8

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** The screen axis later ticks move along, and the sign of that move. */
const timeDirection = (view: ViewParams): { axis: 'x' | 'y'; sign: 1 | -1 } => {
  const probe = { durationTicks: 1, pitch: view.pitch.low }
  const early = noteRect(view, { ...probe, startTick: 0 })
  const late = noteRect(view, { ...probe, startTick: 1000 })
  const dx = late.x - early.x
  const dy = late.y - early.y
  return Math.abs(dx) > Math.abs(dy)
    ? { axis: 'x', sign: dx > 0 ? 1 : -1 }
    : { axis: 'y', sign: dy > 0 ? 1 : -1 }
}

/**
 * The strip's top-left corner, in the note area's coordinates. It goes past the
 * selection's later side, flips to the earlier side when that runs off the area, and
 * is centered on the selection across the other axis.
 */
export const stripAnchor = (
  view: ViewParams,
  selectionRects: readonly Rect[],
  stripSize: Size,
  area: Size,
): { x: number; y: number } => {
  const left = Math.min(...selectionRects.map((r) => r.x))
  const right = Math.max(...selectionRects.map((r) => r.x + r.width))
  const top = Math.min(...selectionRects.map((r) => r.y))
  const bottom = Math.max(...selectionRects.map((r) => r.y + r.height))
  const { axis, sign } = timeDirection(view)

  const [lo, hi, size, extent, crossLo, crossHi, crossSize, crossExtent] =
    axis === 'x'
      ? [left, right, stripSize.width, area.width, top, bottom, stripSize.height, area.height]
      : [top, bottom, stripSize.height, area.height, left, right, stripSize.width, area.width]

  const later = sign > 0 ? hi + GAP_PX : lo - GAP_PX - size
  const earlier = sign > 0 ? lo - GAP_PX - size : hi + GAP_PX
  const fits = (p: number): boolean => p >= 0 && p + size <= extent
  // When neither side fits (a selection spanning the area) the later side is kept and
  // clamped into the area, so the strip may cover part of the selection: staying
  // reachable matters more than staying clear.
  const along = clamp(
    fits(later) || !fits(earlier) ? later : earlier,
    0,
    Math.max(0, extent - size),
  )
  const across = clamp(
    (crossLo + crossHi) / 2 - crossSize / 2,
    0,
    Math.max(0, crossExtent - crossSize),
  )
  return axis === 'x' ? { x: along, y: across } : { x: across, y: along }
}

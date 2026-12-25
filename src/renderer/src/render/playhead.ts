// Where the playhead is on screen: a line across the note area with a cap to drag it by
// at its top-left end (UI_SPEC §6.2).
import { tickLine, timeDirection, type Point, type Rect, type ViewParams } from './transform'

export const PLAYHEAD_WIDTH = 1.5
export const QUIET_PLAYHEAD_WIDTH = 1
const CAP_PX = 12
/** How far around the cap the pointer brings it out. */
const NEAR_PX = 12

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** The line, moved in where the area's edge would cut it; null when its tick is off screen. */
export const playheadLine = (view: ViewParams, tick: number): { from: Point; to: Point } | null => {
  const { from, to } = tickLine(view, tick)
  const vertical = timeDirection(view).y === 0
  const extent = vertical ? view.viewport.width : view.viewport.height
  const at = vertical ? from.x : from.y
  // Half a pixel of slack: while following, the tick sits exactly on the edge.
  if (at < -0.5 || at > extent + 0.5) return null
  const inside = clamp(at, PLAYHEAD_WIDTH / 2, extent - PLAYHEAD_WIDTH / 2)
  return vertical
    ? { from: { x: inside, y: from.y }, to: { x: inside, y: to.y } }
    : { from: { x: from.x, y: inside }, to: { x: to.x, y: inside } }
}

export const playheadCap = (view: ViewParams, tick: number): Rect => {
  const { from } = tickLine(view, tick)
  const { width, height } = view.viewport
  return {
    x: clamp(timeDirection(view).y === 0 ? from.x - CAP_PX / 2 : 0, 0, width - CAP_PX),
    y: clamp(timeDirection(view).x === 0 ? from.y - CAP_PX / 2 : 0, 0, height - CAP_PX),
    width: CAP_PX,
    height: CAP_PX,
  }
}

/** The falling view's playhead is on the keyboard's edge, where a line would add nothing. */
export const atKeyboard = (view: ViewParams, tick: number): boolean =>
  view.orientation === 'falling' && (tick - view.scrollTick) * view.time.pxPerTick < 1

const withinCap = (view: ViewParams, tick: number, x: number, y: number, margin: number) => {
  if (!playheadLine(view, tick)) return false
  const cap = playheadCap(view, tick)
  return (
    x >= cap.x - margin &&
    x < cap.x + cap.width + margin &&
    y >= cap.y - margin &&
    y < cap.y + cap.height + margin
  )
}

/** Whether a note-area point is on the cap of a playhead that's on screen. */
export const onPlayheadCap = (view: ViewParams, tick: number, x: number, y: number): boolean =>
  withinCap(view, tick, x, y, 0)

export const nearPlayheadCap = (view: ViewParams, tick: number, x: number, y: number): boolean =>
  withinCap(view, tick, x, y, NEAR_PX)

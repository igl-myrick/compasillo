// Mouse wheel and trackpad gestures → zoom or scroll. Directions follow document
// scrolling: in falling view later music sits above, so wheel up shows it.
import type { Orientation } from './transform'

export type WheelLike = {
  deltaX: number
  deltaY: number
  /** 0 pixels, 1 lines (common on Linux), 2 pages. */
  deltaMode: 0 | 1 | 2
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}

export type WheelAction =
  { kind: 'zoom'; factor: number } | { kind: 'scroll'; timePx: number; pitchPx: number }

const LINE_PX = 16
const ZOOM_PER_PX = 0.0015

// `+ 0` turns -0 into 0.
const finite = (v: number): number => (Number.isFinite(v) ? v + 0 : 0)

export const wheelAction = (
  e: WheelLike,
  orientation: Orientation,
  pageHeightPx: number,
): WheelAction => {
  const unit = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? pageHeightPx : 1
  const dx = finite(e.deltaX * unit)
  const dy = finite(e.deltaY * unit)
  // Trackpad pinch arrives as Ctrl + wheel.
  if (e.ctrlKey || e.metaKey) return { kind: 'zoom', factor: Math.exp(-dy * ZOOM_PER_PX) }
  if (orientation === 'falling') return { kind: 'scroll', timePx: finite(-dy), pitchPx: 0 }
  const timePx = dx !== 0 ? dx : e.shiftKey ? dy : 0
  return { kind: 'scroll', timePx: finite(timePx), pitchPx: e.shiftKey ? 0 : finite(-dy) }
}

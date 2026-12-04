// The shared (tick, pitch) ↔ screen transform for both views. Everything works in
// two abstract axes, time and pitch; orientation only decides which screen axis
// each one runs along, in `toScreen` and `fromScreen` and nowhere else.
import type { Note } from '../model/types'
import type { PitchAxis } from './pitch-axis'

export type Orientation = 'falling' | 'roll'

/** D12: musical time maps ticks linearly. A 'realtime' kind is a stretch addition. */
export type TimeAxis = { kind: 'musical'; pxPerTick: number }

export interface ViewParams {
  orientation: Orientation
  time: TimeAxis
  pitch: PitchAxis
  /** The tick at the time axis's origin edge: the bottom (falling) or left (roll). */
  scrollTick: number
  pitchScrollPx: number
  viewport: { width: number; height: number }
}

export type Rect = { x: number; y: number; width: number; height: number }

type Interval = { lo: number; hi: number }

/**
 * Falling: pitch runs left to right and time runs up from the bottom edge.
 * Roll: time runs left to right and pitch runs up from the bottom edge.
 */
const toScreen = (view: ViewParams, time: Interval, pitch: Interval): Rect => {
  const [alongX, alongY] = view.orientation === 'falling' ? [pitch, time] : [time, pitch]
  return {
    x: alongX.lo,
    y: view.viewport.height - alongY.hi,
    width: alongX.hi - alongX.lo,
    height: alongY.hi - alongY.lo,
  }
}

const fromScreen = (view: ViewParams, x: number, y: number): { time: number; pitch: number } => {
  const up = view.viewport.height - y
  return view.orientation === 'falling' ? { time: up, pitch: x } : { time: x, pitch: up }
}

const timeExtentPx = (view: ViewParams): number =>
  view.orientation === 'falling' ? view.viewport.height : view.viewport.width

const pitchExtentPx = (view: ViewParams): number =>
  view.orientation === 'falling' ? view.viewport.width : view.viewport.height

const tickToPx = (view: ViewParams, tick: number): number =>
  (tick - view.scrollTick) * view.time.pxPerTick

export const noteRect = (
  view: ViewParams,
  note: Pick<Note, 'startTick' | 'durationTicks' | 'pitch'>,
): Rect => {
  const span = view.pitch.span(note.pitch)
  return toScreen(
    view,
    {
      lo: tickToPx(view, note.startTick),
      hi: tickToPx(view, note.startTick + note.durationTicks),
    },
    { lo: span.start - view.pitchScrollPx, hi: span.end - view.pitchScrollPx },
  )
}

/** The tick (fractional) and pitch under a screen point. */
export const musicAt = (
  view: ViewParams,
  x: number,
  y: number,
): { tick: number; pitch: number | null } => {
  const { time, pitch } = fromScreen(view, x, y)
  return {
    tick: view.scrollTick + time / view.time.pxPerTick,
    pitch: view.pitch.pitchAt(pitch + view.pitchScrollPx),
  }
}

export const visibleTickRange = (view: ViewParams): { from: number; to: number } => ({
  from: view.scrollTick,
  to: view.scrollTick + timeExtentPx(view) / view.time.pxPerTick,
})

/** Every pitch whose lane is at least partly on screen. */
export const visiblePitchRange = (view: ViewParams): { low: number; high: number } => {
  const start = view.pitchScrollPx
  const end = start + pitchExtentPx(view)
  let low = view.pitch.high
  let high = view.pitch.low
  for (let p = view.pitch.low; p <= view.pitch.high; p++) {
    const s = view.pitch.span(p)
    if (s.end > start && s.start < end) {
      low = Math.min(low, p)
      high = Math.max(high, p)
    }
  }
  return { low, high }
}

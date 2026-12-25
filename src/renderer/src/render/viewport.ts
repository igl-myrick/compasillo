// Canvas layout, zoom and scroll. This module and the transform are the only places
// that know which screen axis is time; everything else works in (tick, pitch).
import { MAX_TICK } from '@shared/constants'
import { lastNoteEnd } from '../model/last-note-end'
import { inForce } from '../model/time/changes'
import { measureLengthTicks, nextMeasureStartAtOrAfter } from '../model/time/meter'
import type { MeterChange, Project } from '../model/types'
import { isBlackKey, keyboardPitchAxis, uniformPitchAxis, type PitchAxis } from './pitch-axis'
import type { Orientation, Rect, ViewParams } from './transform'

/** Pixels per tick: a quarter note spans 4.8–480px. */
export const ZOOM_LIMITS = { min: 0.01, max: 1 } as const
/** A quarter note is 48px. */
export const DEFAULT_PX_PER_TICK = 0.1
export const ZOOM_STEP = 1.25
/** UI_SPEC §6.7. */
export const ROLL_KEY_PX = 14
export const ROLL_KEYBOARD_PX = 72
export const EMPTY_CONTENT_MEASURES = 8
export const SCROLL_PAST_END_MEASURES = 16

export type ViewState = {
  orientation: Orientation
  pxPerTick: number
  scrollTick: number
  pitchScrollPx: number
}

/** Rects are canvas coordinates. */
export type CanvasLayout = { noteArea: Rect; keyboard: Rect; pitch: PitchAxis }

type Range = { low: number; high: number }
type Size = { width: number; height: number }

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const nonNegative = (v: number): number => (Number.isFinite(v) && v > 0 ? v : 0)

export const whiteKeyCount = ({ low, high }: Range): number => {
  let n = 0
  for (let p = low; p <= high; p++) if (!isBlackKey(p)) n++
  return n
}

export const layoutCanvas = (orientation: Orientation, size: Size, range: Range): CanvasLayout => {
  const width = nonNegative(size.width)
  const height = nonNegative(size.height)
  if (orientation === 'falling') {
    const whiteKeyPx = width / whiteKeyCount(range)
    const keyboardHeight = Math.min(height, clamp(Math.round(whiteKeyPx * 5), 48, 140))
    return {
      noteArea: { x: 0, y: 0, width, height: height - keyboardHeight },
      keyboard: { x: 0, y: height - keyboardHeight, width, height: keyboardHeight },
      pitch: keyboardPitchAxis(range, whiteKeyPx),
    }
  }
  const keyboardWidth = Math.min(width, ROLL_KEYBOARD_PX)
  return {
    noteArea: { x: keyboardWidth, y: 0, width: width - keyboardWidth, height },
    keyboard: { x: 0, y: 0, width: keyboardWidth, height },
    pitch: uniformPitchAxis(range, ROLL_KEY_PX),
  }
}

/** Positions in the result are relative to the note area's top-left corner. */
export const viewParams = (state: ViewState, layout: CanvasLayout): ViewParams => ({
  orientation: state.orientation,
  time: { kind: 'musical', pxPerTick: state.pxPerTick },
  pitch: layout.pitch,
  scrollTick: state.scrollTick,
  pitchScrollPx: state.orientation === 'falling' ? 0 : state.pitchScrollPx,
  viewport: { width: layout.noteArea.width, height: layout.noteArea.height },
})

export const timeExtentPx = (orientation: Orientation, layout: CanvasLayout): number =>
  orientation === 'falling' ? layout.noteArea.height : layout.noteArea.width

const meterAt = (meters: readonly MeterChange[], tick: number): MeterChange => {
  const current = inForce(meters, tick)
  if (!current) throw new RangeError('A project always has a meter at tick 0')
  return current
}

export const contentEndTick = (project: Project): number => {
  const meters = project.meterChanges
  const end = lastNoteEnd(project)
  if (end > 0) return Math.min(MAX_TICK, nextMeasureStartAtOrAfter(meters, end))
  let tick = 0
  for (let i = 0; i < EMPTY_CONTENT_MEASURES; i++)
    tick = nextMeasureStartAtOrAfter(meters, tick + 1)
  return Math.min(MAX_TICK, tick)
}

export const maxScrollTick = (project: Project): number => {
  const end = contentEndTick(project)
  const measure = measureLengthTicks(meterAt(project.meterChanges, end))
  return Math.min(MAX_TICK, end + SCROLL_PAST_END_MEASURES * measure)
}

const clampScroll = (tick: number, project: Project): number =>
  clamp(Number.isFinite(tick) ? tick : 0, 0, maxScrollTick(project))

export const zoomAt = (
  state: ViewState,
  factor: number,
  anchorPx: number,
  project: Project,
): ViewState => {
  if (!Number.isFinite(factor) || factor <= 0) return state
  const anchor = Number.isFinite(anchorPx) ? anchorPx : 0
  const tickAtAnchor = state.scrollTick + anchor / state.pxPerTick
  const pxPerTick = clamp(state.pxPerTick * factor, ZOOM_LIMITS.min, ZOOM_LIMITS.max)
  return {
    ...state,
    pxPerTick,
    scrollTick: clampScroll(tickAtAnchor - anchor / pxPerTick, project),
  }
}

/** While following, the roll turns the page here, and puts the playhead there. */
const PAGE_AT = 0.9
const PAGE_TO = 0.1

/** The scroll that keeps the playhead in view: on the keyboard's edge, or paging in the roll. */
export const followScroll = (state: ViewState, layout: CanvasLayout, tick: number): number => {
  if (state.orientation === 'falling') return Math.max(0, tick)
  const width = timeExtentPx('roll', layout)
  const at = (tick - state.scrollTick) * state.pxPerTick
  if (at >= 0 && at <= PAGE_AT * width) return state.scrollTick
  return Math.max(0, tick - (PAGE_TO * width) / state.pxPerTick)
}

export const scrollTimeBy = (state: ViewState, px: number, project: Project): ViewState => ({
  ...state,
  scrollTick: clampScroll(
    state.scrollTick + (Number.isFinite(px) ? px : 0) / state.pxPerTick,
    project,
  ),
})

const maxPitchScroll = (layout: CanvasLayout): number =>
  Math.max(0, layout.pitch.extent - layout.noteArea.height)

export const scrollPitchBy = (state: ViewState, px: number, layout: CanvasLayout): ViewState => ({
  ...state,
  pitchScrollPx:
    state.orientation === 'falling'
      ? 0
      : clamp(state.pitchScrollPx + (Number.isFinite(px) ? px : 0), 0, maxPitchScroll(layout)),
})

/** Clamps a pitch scroll to a (possibly new) layout. */
export const clampPitchScroll = (px: number, layout: CanvasLayout): number =>
  clamp(px, 0, maxPitchScroll(layout))

/** The roll's pitch scroll that centers the notes (or middle C) in the note area. */
export const centerPitchScroll = (project: Project, layout: CanvasLayout): number => {
  let low = Infinity
  let high = -Infinity
  for (const track of project.tracks) {
    for (const n of track.notes) {
      low = Math.min(low, n.pitch)
      high = Math.max(high, n.pitch)
    }
  }
  const mid = Number.isFinite(low) ? (low + high) / 2 : 60
  const lower = layout.pitch.span(Math.floor(mid))
  const upper = layout.pitch.span(Math.ceil(mid))
  const center = (lower.start + upper.end) / 2
  return clampPitchScroll(Math.round(center - layout.noteArea.height / 2), layout)
}

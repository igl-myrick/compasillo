// Hit-testing in screen space through the shared transform, so it works the same in
// both views and returns note IDs.
import type { Note } from '../model/types'
import { isBlackKey } from './pitch-axis'
import { noteRect, type Rect, type ViewParams } from './transform'

const contains = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height

const normalize = (r: Rect): Rect => ({
  x: Math.min(r.x, r.x + r.width),
  y: Math.min(r.y, r.y + r.height),
  width: Math.abs(r.width),
  height: Math.abs(r.height),
})

const intersects = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** Black-key notes win (they're drawn on top), then the later start. */
export const noteAt = (
  view: ViewParams,
  notes: readonly Note[],
  x: number,
  y: number,
): string | null => {
  let best: Note | null = null
  for (const note of notes) {
    if (!contains(noteRect(view, note), x, y)) continue
    if (
      !best ||
      Number(isBlackKey(note.pitch)) - Number(isBlackKey(best.pitch)) > 0 ||
      (isBlackKey(note.pitch) === isBlackKey(best.pitch) && note.startTick > best.startTick)
    ) {
      best = note
    }
  }
  return best?.id ?? null
}

/** Every note the rect touches. The rect may have negative width or height. */
export const notesInRect = (view: ViewParams, notes: readonly Note[], rect: Rect): string[] => {
  const area = normalize(rect)
  return notes.filter((note) => intersects(noteRect(view, note), area)).map((n) => n.id)
}

/**
 * Every note touched by the box around two notes: box select's rule. In ticks and
 * pitches, not px, so a note that only meets the box's edge is never caught by rounding.
 */
export const notesBetween = (notes: readonly Note[], a: Note, b: Note): string[] => {
  const from = Math.min(a.startTick, b.startTick)
  const to = Math.max(a.startTick + a.durationTicks, b.startTick + b.durationTicks)
  const low = Math.min(a.pitch, b.pitch)
  const high = Math.max(a.pitch, b.pitch)
  return notes
    .filter(
      (n) =>
        n.startTick < to &&
        n.startTick + n.durationTicks > from &&
        n.pitch >= low &&
        n.pitch <= high,
    )
    .map((n) => n.id)
}

/** Screen px past the end of a note that still grab its end edge. */
const EDGE_OUTSIDE_PX = 6
/** Screen px inside the end, never more than a quarter of the note's length. */
const EDGE_INSIDE_PX = 2
/** A seam between touching same-pitch notes gets this much on each side for the earlier note. */
const SEAM_PX = 3

type EndEdge = {
  /** Which screen axis time runs along. */
  axis: 'x' | 'y'
  /** Screen coordinate of the end tick along that axis. */
  end: number
  /** +1 when the end lies at the higher coordinate than the start, else -1. */
  dir: 1 | -1
  lengthPx: number
}

// The growth of a longer copy of the note tells where its end is, so no orientation
// name is needed here.
const endEdgeOf = (view: ViewParams, note: Note): EndEdge => {
  const r = noteRect(view, note)
  const longer = noteRect(view, { ...note, durationTicks: note.durationTicks + 1000 })
  if (longer.x + longer.width > r.x + r.width) {
    return { axis: 'x', end: r.x + r.width, dir: 1, lengthPx: r.width }
  }
  if (longer.x < r.x) return { axis: 'x', end: r.x, dir: -1, lengthPx: r.width }
  if (longer.y + longer.height > r.y + r.height) {
    return { axis: 'y', end: r.y + r.height, dir: 1, lengthPx: r.height }
  }
  return { axis: 'y', end: r.y, dir: -1, lengthPx: r.height }
}

/** The note whose end-edge resize zone holds the point (UI_SPEC §6.2), if any. */
export const endEdgeAt = (
  view: ViewParams,
  notes: readonly Note[],
  x: number,
  y: number,
): string | null => {
  for (const note of notes) {
    const rect = noteRect(view, note)
    const edge = endEdgeOf(view, note)
    const [along, across, lo, hi] =
      edge.axis === 'x' ? [x, y, rect.y, rect.y + rect.height] : [y, x, rect.x, rect.x + rect.width]
    if (across < lo || across >= hi) continue
    const seam = notes.some(
      (o) => o.pitch === note.pitch && o.startTick === note.startTick + note.durationTicks,
    )
    const outside = seam ? SEAM_PX : EDGE_OUTSIDE_PX
    const inside = Math.min(seam ? SEAM_PX : EDGE_INSIDE_PX, edge.lengthPx / 4)
    const past = (along - edge.end) * edge.dir
    if (past >= -inside && past <= outside) return note.id
  }
  return null
}

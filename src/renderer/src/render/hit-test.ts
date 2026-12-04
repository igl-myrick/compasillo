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

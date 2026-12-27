// Where each on-screen key is drawn (UI_SPEC §6.7). Rects are canvas coordinates.
import { isBlackKey } from './pitch-axis'
import type { Rect, ViewParams } from './transform'
import type { CanvasLayout } from './viewport'

export type KeyRect = { pitch: number; black: boolean; rect: Rect }

const FALLING_BLACK_LENGTH = 0.62
const ROLL_BLACK_LENGTH = 0.6

const intersects = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

/** White keys first, then black keys, so blacks draw on top. Only visible keys. */
export const planKeyboard = (view: ViewParams, layout: CanvasLayout): KeyRect[] => {
  const kb = layout.keyboard
  const whites: KeyRect[] = []
  const blacks: KeyRect[] = []
  for (let pitch = layout.pitch.low; pitch <= layout.pitch.high; pitch++) {
    const black = isBlackKey(pitch)
    const span = layout.pitch.face(pitch)
    // The roll gives every pitch a row, and the white keys either side of a black one meet
    // halfway across its row.
    const reach = (next: number): number =>
      !black && next >= layout.pitch.low && next <= layout.pitch.high && isBlackKey(next)
        ? (span.end - span.start) / 2
        : 0
    let rect: Rect
    if (view.orientation === 'falling') {
      // Black keys hang from the top edge, where the notes arrive.
      rect = {
        x: kb.x + span.start,
        y: kb.y,
        width: span.end - span.start,
        height: black ? Math.round(kb.height * FALLING_BLACK_LENGTH) : kb.height,
      }
    } else {
      // Pitch runs up from the bottom; black keys reach in from the note area's side.
      const width = black ? kb.width * ROLL_BLACK_LENGTH : kb.width
      rect = {
        x: kb.x + kb.width - width,
        y: kb.y + kb.height - (span.end + reach(pitch + 1) - view.pitchScrollPx),
        width,
        height: span.end - span.start + reach(pitch + 1) + reach(pitch - 1),
      }
    }
    if (!intersects(rect, kb)) continue
    ;(black ? blacks : whites).push({ pitch, black, rect })
  }
  return [...whites, ...blacks]
}

const contains = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height

/** The key under a point. Black keys sit on top, so they are checked first. */
export const keyAt = (keys: readonly KeyRect[], x: number, y: number): number | null => {
  const hit =
    keys.find((k) => k.black && contains(k.rect, x, y)) ??
    keys.find((k) => !k.black && contains(k.rect, x, y))
  return hit?.pitch ?? null
}

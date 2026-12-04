// Editor-only drawing state: what the pointer and selection add on top of the notes.
// Input code fills this in; the renderer only reads it.
import type { Rect } from './transform'

export type EditorOverlay = {
  selection: ReadonlySet<string>
  hoverId: string | null
  /** Screen rect in note-area coordinates; may have negative size. */
  box: Rect | null
  insertion: { tick: number; pitch: number } | null
}

export const EMPTY_OVERLAY: EditorOverlay = {
  selection: new Set<string>(),
  hoverId: null,
  box: null,
  insertion: null,
}

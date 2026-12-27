// Editor-only drawing state: what the pointer and selection add on top of the notes.
// Input code fills this in; the renderer only reads it.
import type { Note } from '../model/types'
import type { Rect } from './transform'

export type EditorOverlay = {
  selection: ReadonlySet<string>
  hoverId: string | null
  /** Screen rect in note-area coordinates; may have negative size. */
  box: Rect | null
  insertion: { tick: number; pitch: number } | null
  /** A move or resize drag in progress, drawn where the notes would land. */
  preview: {
    /** Ghost notes at their would-be positions. */
    notes: readonly Pick<Note, 'id' | 'pitch' | 'startTick' | 'durationTicks' | 'hand'>[]
    refused: boolean
    /** Existing notes the preview would hit. */
    hitIds: ReadonlySet<string>
  } | null
  /** Notes a refused edit outlines until `until` (a performance.now() time). */
  flash: { ids: ReadonlySet<string>; until: number } | null
  /** Split by pitch is open: selected notes show the hand they would get. */
  split: { pitch: number } | null
  /** The measure whose add tab is hovered or has its popup open. */
  hoverTab: number | null
  /** The playhead's cap shows only with the pointer near it or dragging it. */
  playhead: 'idle' | 'near' | 'dragging'
  /** The on-screen key held with the pointer. */
  heldKey: number | null
}

export const EMPTY_OVERLAY: EditorOverlay = {
  selection: new Set<string>(),
  hoverId: null,
  box: null,
  insertion: null,
  preview: null,
  flash: null,
  split: null,
  hoverTab: null,
  playhead: 'idle',
  heldKey: null,
}

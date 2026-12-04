// Turns pointer events into editing intents. Everything is in note-area screen
// coordinates and goes through the shared transform, so nothing here knows which
// axis is time. The controller keeps only its own drag state; the caller applies
// the intents and supplies the current view, project and selection on every call.
import { GRID_TICKS, type GridId, type GridSetting } from '../../model/grid'
import type { Project } from '../../model/types'
import { noteAt, notesInRect } from '../../render/hit-test'
import { gridCellStart } from '../../render/snapping'
import { musicAt, type Rect, type ViewParams } from '../../render/transform'

export type PointerInput = {
  x: number
  y: number
  shift: boolean
  alt: boolean
  /** Only the primary button (0) starts gestures. */
  button: number
  time: number
}

export type GestureEnv = {
  view: ViewParams
  project: Project
  selection: readonly string[]
  grid: GridId
  gridSetting: GridSetting
}

export type Intent =
  | { kind: 'none' }
  | { kind: 'place'; tick: number; pitch: number; durationTicks: number }
  | { kind: 'select'; ids: readonly string[]; audition: readonly string[] }
  | { kind: 'insertion'; tick: number; pitch: number }
  /** `ids` are the notes the rect touches; the caller unions them with the selection at drag start when additive. */
  | { kind: 'box'; rect: Rect; ids: readonly string[]; additive: boolean; done: boolean }

export interface GestureController {
  down(p: PointerInput, env: GestureEnv): Intent
  move(p: PointerInput, env: GestureEnv): Intent
  up(p: PointerInput, env: GestureEnv): Intent
  doubleClick(p: PointerInput, env: GestureEnv): Intent
  hover(p: PointerInput, env: GestureEnv): string | null
}

export const DRAG_THRESHOLD_PX = 4

const NONE: Intent = { kind: 'none' }

type State =
  | { mode: 'idle' }
  | { mode: 'empty'; x: number; y: number; shift: boolean }
  // Down on an already-selected note: the selection is kept until we know it's a click.
  | { mode: 'selected-note'; id: string; x: number; y: number; dragged: boolean }
  | { mode: 'box'; x: number; y: number; shift: boolean }

const IDLE: State = { mode: 'idle' }

const inNoteArea = (view: ViewParams, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < view.viewport.width && y < view.viewport.height

const allNotes = (project: Project) => project.tracks.flatMap((t) => t.notes)

const boxIntent = (
  s: { x: number; y: number; shift: boolean },
  p: PointerInput,
  env: GestureEnv,
  done: boolean,
): Intent => {
  const rect: Rect = { x: s.x, y: s.y, width: p.x - s.x, height: p.y - s.y }
  return {
    kind: 'box',
    rect,
    ids: notesInRect(env.view, allNotes(env.project), rect),
    additive: s.shift,
    done,
  }
}

export const createGestureController = (): GestureController => {
  let state: State = IDLE

  const noteUnder = (p: PointerInput, env: GestureEnv): string | null =>
    inNoteArea(env.view, p.x, p.y) ? noteAt(env.view, allNotes(env.project), p.x, p.y) : null

  return {
    down(p, env) {
      state = IDLE
      if (p.button !== 0 || !inNoteArea(env.view, p.x, p.y)) return NONE
      const id = noteUnder(p, env)
      const selected = id !== null && env.selection.includes(id)
      if (id !== null) {
        if (p.shift) {
          const ids = selected ? env.selection.filter((s) => s !== id) : [...env.selection, id]
          return { kind: 'select', ids, audition: selected ? [] : [id] }
        }
        if (selected) {
          state = { mode: 'selected-note', id, x: p.x, y: p.y, dragged: false }
          return NONE
        }
        return { kind: 'select', ids: [id], audition: [id] }
      }
      // Off the keys there is nothing to point at, so no gesture starts.
      if (musicAt(env.view, p.x, p.y).pitch === null) return NONE
      state = { mode: 'empty', x: p.x, y: p.y, shift: p.shift }
      return NONE
    },

    move(p, env) {
      if (state.mode === 'empty') {
        if (Math.hypot(p.x - state.x, p.y - state.y) <= DRAG_THRESHOLD_PX) return NONE
        state = { mode: 'box', x: state.x, y: state.y, shift: state.shift }
      }
      if (state.mode === 'selected-note' && !state.dragged) {
        // Task 6 turns this drag into a move; recording it keeps the release from narrowing.
        state.dragged = Math.hypot(p.x - state.x, p.y - state.y) > DRAG_THRESHOLD_PX
      }
      return state.mode === 'box' ? boxIntent(state, p, env, false) : NONE
    },

    up(p, env) {
      const s = state
      state = IDLE
      if (s.mode === 'box') return boxIntent(s, p, env, true)
      if (s.mode === 'selected-note') {
        const dragged = s.dragged || Math.hypot(p.x - s.x, p.y - s.y) > DRAG_THRESHOLD_PX
        return dragged ? NONE : { kind: 'select', ids: [s.id], audition: [] }
      }
      if (s.mode === 'empty') {
        // Insertion goes where the press landed, not where a few pixels of jitter ended.
        const { tick, pitch } = musicAt(env.view, s.x, s.y)
        if (pitch === null) return NONE
        return {
          kind: 'insertion',
          tick: gridCellStart(env.project.meterChanges, tick, env.gridSetting),
          pitch,
        }
      }
      return NONE
    },

    doubleClick(p, env) {
      state = IDLE
      if (p.button !== 0 || !inNoteArea(env.view, p.x, p.y)) return NONE
      const id = noteUnder(p, env)
      if (id !== null) {
        return {
          kind: 'select',
          ids: [id],
          audition: env.selection.length === 1 && env.selection[0] === id ? [] : [id],
        }
      }
      const { tick, pitch } = musicAt(env.view, p.x, p.y)
      if (pitch === null) return NONE
      return {
        kind: 'place',
        tick: gridCellStart(env.project.meterChanges, tick, env.gridSetting),
        pitch,
        durationTicks: GRID_TICKS[env.grid],
      }
    },

    hover(p, env) {
      return noteUnder(p, env)
    },
  }
}

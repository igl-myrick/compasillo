// Turns pointer events into editing intents. Everything is in note-area screen
// coordinates and goes through the shared transform, so nothing here knows which
// axis is time. The controller keeps only its own drag state; the caller applies
// the intents and supplies the current view, project and selection on every call.
import { GRID_TICKS, type GridId, type GridSetting } from '../../model/grid'
import type { Project } from '../../model/types'
import { endEdgeAt, noteAt, notesBetween, notesInRect } from '../../render/hit-test'
import { markerAt, type MarkerLabel, type MarkerTarget } from '../../render/markers'
import { gridCellStart, snapStartTick } from '../../render/snapping'
import {
  musicAt,
  placeAt,
  pointAt,
  type MusicPlace,
  type Rect,
  type ViewParams,
} from '../../render/transform'

export type PointerInput = {
  x: number
  y: number
  shift: boolean
  /** Ctrl, or Cmd on macOS. */
  mod: boolean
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
  /** How long a placed note is (UI_SPEC §6.3). */
  newNoteTicks: number
  /** A change label's drawn width in px, so hit-testing matches the canvas. */
  labelWidth: (label: MarkerLabel) => number
}

/** A tab or notch wins over a note; a note wins over a label it crosses. */
export type HoverTarget =
  { kind: 'note'; id: string } | { kind: 'marker'; target: MarkerTarget } | null

export type Intent =
  | { kind: 'none' }
  | {
      kind: 'place'
      tick: number
      pitch: number
      durationTicks: number
      /** Alt held: the note goes to the hand that isn't active. */
      otherHand: boolean
    }
  | { kind: 'select'; ids: readonly string[]; audition: readonly string[] }
  | { kind: 'insertion'; tick: number; pitch: number }
  /** A press on a tab, a notch, or a label with no note under it. */
  | { kind: 'marker'; target: MarkerTarget }
  /** `ids` are the notes the rect touches; the caller unions them with the selection at drag start when additive. */
  | { kind: 'box'; rect: Rect; ids: readonly string[]; additive: boolean; done: boolean }
  /** The caller previews with the command on every intent and commits on `done`. */
  | {
      kind: 'drag'
      /** Copy leaves the notes where they are and adds copies at the new place. */
      op: 'move' | 'copy'
      ids: readonly string[]
      deltaTick: number
      deltaPitch: number
      done: boolean
    }
  /** `grabbedId` is the note whose end was grabbed: its new length sets the new-note length. */
  | {
      kind: 'drag'
      op: 'resize'
      ids: readonly string[]
      grabbedId: string
      deltaTick: number
      done: boolean
    }

export interface GestureController {
  down(p: PointerInput, env: GestureEnv): Intent
  move(p: PointerInput, env: GestureEnv): Intent
  up(p: PointerInput, env: GestureEnv): Intent
  doubleClick(p: PointerInput, env: GestureEnv): Intent
  hover(p: PointerInput, env: GestureEnv): HoverTarget
  /** Drops any gesture in progress without emitting anything (pointercancel). */
  cancel(): void
}

export const DRAG_THRESHOLD_PX = 4

const NONE: Intent = { kind: 'none' }

type State =
  | { mode: 'idle' }
  // `start` is where the press landed in the music, which scrolling doesn't move.
  | { mode: 'empty'; x: number; y: number; start: MusicPlace; additive: boolean }
  // Down on a note body or its end edge. An already-selected note keeps the whole
  // selection until we know it's a click; `ids` is what a drag would act on.
  | {
      mode: 'note'
      op: 'move' | 'copy' | 'resize'
      id: string
      ids: readonly string[]
      wasSelected: boolean
      x: number
      y: number
      dragged: boolean
      grabbedStart: number
      grabbedEnd: number
      downTick: number
      downPitch: number | null
      lastDeltaPitch: number
      /** Snap for this whole drag: Alt at down flips it. */
      snap: GridSetting
    }
  | { mode: 'box'; start: MusicPlace; additive: boolean }

const IDLE: State = { mode: 'idle' }

const inNoteArea = (view: ViewParams, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < view.viewport.width && y < view.viewport.height

const allNotes = (project: Project) => project.tracks.flatMap((t) => t.notes)

const boxIntent = (
  s: { start: MusicPlace; additive: boolean },
  p: PointerInput,
  env: GestureEnv,
  done: boolean,
): Intent => {
  const from = pointAt(env.view, s.start)
  const rect: Rect = { ...from, width: p.x - from.x, height: p.y - from.y }
  return {
    kind: 'box',
    rect,
    ids: notesInRect(env.view, allNotes(env.project), rect),
    additive: s.additive,
    done,
  }
}

const dragIntent = (
  s: Extract<State, { mode: 'note' }>,
  p: PointerInput,
  env: GestureEnv,
  done: boolean,
): Intent => {
  const rawDelta = musicAt(env.view, p.x, p.y).tick - s.downTick
  const meters = env.project.meterChanges
  if (s.op === 'resize') {
    const minLength = s.snap === 'none' ? 1 : GRID_TICKS[env.grid]
    const end = Math.max(
      snapStartTick(meters, s.grabbedEnd + rawDelta, s.snap),
      s.grabbedStart + minLength,
    )
    return {
      kind: 'drag',
      op: 'resize',
      ids: s.ids,
      grabbedId: s.id,
      deltaTick: end - s.grabbedEnd,
      done,
    }
  }
  const { pitch } = musicAt(env.view, p.x, p.y)
  if (pitch !== null && s.downPitch !== null) s.lastDeltaPitch = pitch - s.downPitch
  const target = s.grabbedStart + rawDelta
  // snapStartTick clamps at 0, which would hide a move before the start from the
  // command that has to refuse it, so a negative target keeps its raw delta. A target
  // less than half a step before the start is just a rounding to tick 0, though.
  const step = s.snap === 'none' ? 0 : GRID_TICKS[s.snap]
  const deltaTick =
    target < 0 && target <= -step / 2
      ? Math.round(rawDelta)
      : snapStartTick(meters, target, s.snap) - s.grabbedStart
  return { kind: 'drag', op: s.op, ids: s.ids, deltaTick, deltaPitch: s.lastDeltaPitch, done }
}

export const createGestureController = (): GestureController => {
  let state: State = IDLE
  /** The last note clicked: where a Shift-click's box starts. */
  let clickedId: string | null = null

  // The last clicked note counts only while it's selected, so the start is always
  // visible. Otherwise a lone selected note serves, such as one just placed.
  const rangeStart = (env: GestureEnv): string | null => {
    if (clickedId !== null && env.selection.includes(clickedId)) return clickedId
    return env.selection.length === 1 ? (env.selection[0] ?? null) : null
  }

  const noteUnder = (p: PointerInput, env: GestureEnv): string | null =>
    inNoteArea(env.view, p.x, p.y) ? noteAt(env.view, allNotes(env.project), p.x, p.y) : null

  const markerUnder = (p: PointerInput, env: GestureEnv): MarkerTarget | null =>
    inNoteArea(env.view, p.x, p.y)
      ? markerAt(env.view, env.project, p.x, p.y, env.labelWidth)
      : null

  return {
    down(p, env) {
      state = IDLE
      if (p.button !== 0 || !inNoteArea(env.view, p.x, p.y)) return NONE
      const marker = markerUnder(p, env)
      if (marker && marker.kind !== 'label') return { kind: 'marker', target: marker }
      const edgeId = p.shift || p.mod ? null : endEdgeAt(env.view, allNotes(env.project), p.x, p.y)
      const id = edgeId ?? noteUnder(p, env)
      const selected = id !== null && env.selection.includes(id)
      if (id !== null) {
        const notes = allNotes(env.project)
        const note = notes.find((n) => n.id === id)
        if (!note) return NONE
        if (p.shift) {
          const startId = rangeStart(env)
          const start = notes.find((n) => n.id === startId) ?? note
          clickedId = start.id
          const range = notesBetween(notes, start, note)
          return {
            kind: 'select',
            ids: p.mod ? [...new Set([...env.selection, ...range])] : range,
            audition: selected ? [] : [id],
          }
        }
        if (!p.mod) clickedId = id
        const at = musicAt(env.view, p.x, p.y)
        state = {
          mode: 'note',
          op: p.mod ? 'copy' : edgeId !== null ? 'resize' : 'move',
          id,
          ids: selected ? env.selection : [id],
          wasSelected: selected,
          x: p.x,
          y: p.y,
          dragged: false,
          grabbedStart: note.startTick,
          grabbedEnd: note.startTick + note.durationTicks,
          downTick: at.tick,
          downPitch: at.pitch,
          lastDeltaPitch: 0,
          snap: p.alt ? (env.gridSetting === 'none' ? env.grid : 'none') : env.gridSetting,
        }
        // With Ctrl nothing changes yet: this may be the start of a copy.
        return selected || p.mod ? NONE : { kind: 'select', ids: [id], audition: [id] }
      }
      if (marker) return { kind: 'marker', target: marker }
      // Off the keys there is nothing to point at, so no gesture starts.
      if (musicAt(env.view, p.x, p.y).pitch === null) return NONE
      const start = placeAt(env.view, p.x, p.y)
      state = { mode: 'empty', x: p.x, y: p.y, start, additive: p.shift || p.mod }
      return NONE
    },

    move(p, env) {
      if (state.mode === 'empty') {
        if (Math.hypot(p.x - state.x, p.y - state.y) <= DRAG_THRESHOLD_PX) return NONE
        state = { mode: 'box', start: state.start, additive: state.additive }
      }
      if (state.mode === 'note') {
        if (!state.dragged) {
          state.dragged = Math.hypot(p.x - state.x, p.y - state.y) > DRAG_THRESHOLD_PX
        }
        return state.dragged ? dragIntent(state, p, env, false) : NONE
      }
      return state.mode === 'box' ? boxIntent(state, p, env, false) : NONE
    },

    up(p, env) {
      const s = state
      state = IDLE
      if (s.mode === 'box') return boxIntent(s, p, env, true)
      if (s.mode === 'note') {
        const dragged = s.dragged || Math.hypot(p.x - s.x, p.y - s.y) > DRAG_THRESHOLD_PX
        if (dragged) return dragIntent(s, p, env, true)
        if (s.op === 'copy') {
          clickedId = s.wasSelected ? null : s.id
          return s.wasSelected
            ? { kind: 'select', ids: env.selection.filter((id) => id !== s.id), audition: [] }
            : { kind: 'select', ids: [...env.selection, s.id], audition: [s.id] }
        }
        // A click on an unselected note already selected it at down.
        return s.wasSelected ? { kind: 'select', ids: [s.id], audition: [] } : NONE
      }
      if (s.mode === 'empty') {
        // A missed Ctrl-click or Shift-click keeps the selection.
        if (s.additive) return NONE
        // Insertion goes where the press landed, not where a few pixels of jitter ended.
        const from = pointAt(env.view, s.start)
        const { tick, pitch } = musicAt(env.view, from.x, from.y)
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
      // With a key held, two quick clicks are two clicks, already handled on their own.
      if (p.button !== 0 || p.shift || p.mod) return NONE
      // The edge zone reaches past the note, so it is checked before the note-area test.
      if (endEdgeAt(env.view, allNotes(env.project), p.x, p.y) !== null) return NONE
      if (!inNoteArea(env.view, p.x, p.y)) return NONE
      // The press already opened the tab's popup; a note doesn't go under a tab.
      const marker = markerUnder(p, env)
      if (marker && marker.kind !== 'label') return NONE
      const id = noteUnder(p, env)
      if (id !== null) {
        return {
          kind: 'select',
          ids: [id],
          audition: env.selection.length === 1 && env.selection[0] === id ? [] : [id],
        }
      }
      // Nor under a change label, whose popup the press opened too.
      if (marker) return NONE
      const { tick, pitch } = musicAt(env.view, p.x, p.y)
      if (pitch === null) return NONE
      return {
        kind: 'place',
        tick: gridCellStart(env.project.meterChanges, tick, env.gridSetting),
        pitch,
        durationTicks: env.newNoteTicks,
        otherHand: p.alt,
      }
    },

    hover(p, env) {
      const marker = markerUnder(p, env)
      if (marker && marker.kind !== 'label') return { kind: 'marker', target: marker }
      const id = noteUnder(p, env)
      if (id !== null) return { kind: 'note', id }
      return marker ? { kind: 'marker', target: marker } : null
    },

    cancel() {
      state = IDLE
    },
  }
}

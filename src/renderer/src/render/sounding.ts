// Which notes a Showcase frame needs. Looked up rather than filtered, so a long piece
// costs a frame no more than a short one.
import { tickToSeconds } from '../model/time/tempo'
import type { Note, Project, TempoChange } from '../model/types'
import { isBlackKey } from './pitch-axis'

export type NoteIndex = {
  /** Notes overlapping [from, to), black keys last. */
  visible: (from: number, to: number) => readonly Note[]
  /** Notes with startTick <= tick < end. */
  soundingAt: (tick: number) => readonly Note[]
}

const endOf = (n: Note): number => n.startTick + n.durationTicks

const buildIndex = (project: Project): NoteIndex => {
  const notes = project.tracks.flatMap((t) => t.notes).sort((a, b) => a.startTick - b.startTick)
  // The latest end among the notes up to each one: once it's too early, so is every
  // note before it.
  const latestEnd: number[] = []
  let latest = -Infinity
  for (const n of notes) {
    latest = Math.max(latest, endOf(n))
    latestEnd.push(latest)
  }

  /** How many notes start before `tick`, or at it too when `inclusive`. */
  const startedBy = (tick: number, inclusive: boolean): number => {
    let lo = 0
    let hi = notes.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      const start = notes[mid]?.startTick ?? Infinity
      if (start < tick || (inclusive && start === tick)) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  /** Those among the first `count` that end after `tick`, white keys then black. */
  const endingAfter = (count: number, tick: number): Note[] => {
    const whites: Note[] = []
    const blacks: Note[] = []
    for (let i = count - 1; i >= 0 && (latestEnd[i] ?? -Infinity) > tick; i--) {
      const n = notes[i]
      if (n && endOf(n) > tick) (isBlackKey(n.pitch) ? blacks : whites).push(n)
    }
    return [...whites, ...blacks]
  }

  return {
    visible: (from, to) => endingAfter(startedBy(to, false), from),
    soundingAt: (tick) => endingAfter(startedBy(tick, true), tick),
  }
}

const indexes = new WeakMap<Project, NoteIndex>()

/** Cached per project object, which never changes in place. */
export const noteIndexOf = (project: Project): NoteIndex => {
  let index = indexes.get(project)
  if (!index) {
    index = buildIndex(project)
    indexes.set(project, index)
  }
  return index
}

/** The glow rises to full strength, then settles to this while the note is held. */
const GLOW_HELD = 0.6
const GLOW_RISE_S = 0.08
const GLOW_SETTLE_S = 0.15
export const GLOW_FADE_S = 0.25

/** How strongly a note's key glows, 0 to 1. From its arguments alone, never earlier frames (D20). */
export const glowAt = (note: Note, tick: number, tempos: readonly TempoChange[]): number => {
  if (tick < note.startTick) return 0
  const start = tickToSeconds(tempos, note.startTick)
  const end = tickToSeconds(tempos, endOf(note))
  const now = tickToSeconds(tempos, tick)
  // The rise carries on past the end of a very short note, which would barely glow otherwise.
  const rise = Math.min(1, (now - start) / GLOW_RISE_S)
  const settling = Math.max(0, Math.min(now, end) - start - GLOW_RISE_S)
  const left = Math.max(0, 1 - settling / GLOW_SETTLE_S)
  const held = GLOW_HELD + (1 - GLOW_HELD) * left * left
  return rise * held * Math.min(1, Math.max(0, 1 - (now - end) / GLOW_FADE_S))
}

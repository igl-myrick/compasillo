// Note edit commands. Every check runs before any change: a refused edit changes
// nothing and returns the notes involved, so the UI can highlight them (D10).
import { LAYOUT_RANGES, LIMITS, MAX_TICK } from '@shared/constants'
import { edit } from '../immer'
import { overlapsWith } from '../overlap'
import type { NewNote, Note, Project, Track } from '../types'
import { invalid, type Command, type CommandResult } from './types'

type Located = { track: Track; trackIndex: number; note: Note }

/** Finds every note by ID, or returns the first unknown ID. */
export const locateNotes = (
  project: Project,
  noteIds: readonly string[],
): { found: Located[] } | { missing: string } => {
  const byId = new Map<string, Located>()
  project.tracks.forEach((track, trackIndex) => {
    for (const note of track.notes) byId.set(note.id, { track, trackIndex, note })
  })
  const found: Located[] = []
  for (const id of noteIds) {
    const located = byId.get(id)
    if (!located) return { missing: id }
    found.push(located)
  }
  return { found }
}

const isValidVelocity = (v: number): boolean =>
  Number.isInteger(v) && v >= LIMITS.velocity[0] && v <= LIMITS.velocity[1]

// Safe integers only, and ending within the length cap, so every edited project saves.
const isValidNote = (n: NewNote): boolean =>
  Number.isSafeInteger(n.startTick) &&
  n.startTick >= 0 &&
  Number.isSafeInteger(n.durationTicks) &&
  n.durationTicks >= 1 &&
  n.startTick + n.durationTicks <= MAX_TICK &&
  Number.isInteger(n.pitch) &&
  isValidVelocity(n.velocity)

/** Existing candidates are reported by ID, new ones by index. */
const refusal = (
  reason: 'overlap' | 'out-of-range',
  candidates: readonly NewNote[] | readonly Note[],
  existingIds: readonly string[],
  indexes: readonly number[],
): CommandResult => {
  const noteIds = [...existingIds]
  const newNoteIndexes: number[] = []
  for (const i of indexes) {
    const c = candidates[i]
    if (c && 'id' in c) noteIds.push(c.id)
    else newNoteIndexes.push(i)
  }
  return { ok: false, reason, noteIds, newNoteIndexes }
}

/**
 * Checks notes about to be placed in one track: shape, layout range, then same-pitch
 * overlap with the track's other notes and with each other. Candidates may be
 * existing notes at their new positions; their old positions don't count.
 */
const checkPlacement = (
  project: Project,
  track: Track,
  candidates: readonly NewNote[] | readonly Note[],
): CommandResult | null => {
  const bad = candidates.findIndex((c) => !isValidNote(c))
  const badNote = candidates[bad]
  if (badNote) {
    const label = 'id' in badNote ? `Note ${badNote.id}` : `New note ${bad}`
    return invalid(`${label} has an invalid position, length, pitch or velocity`)
  }

  const { low, high } = LAYOUT_RANGES[project.layout]
  const outside = candidates.flatMap((c, i) => (c.pitch < low || c.pitch > high ? [i] : []))
  if (outside.length > 0) return refusal('out-of-range', candidates, [], outside)

  const { noteIds, candidateIndexes } = overlapsWith(track.notes, candidates)
  if (candidateIndexes.length > 0) return refusal('overlap', candidates, noteIds, candidateIndexes)
  return null
}

/** Applies `change` to copies of the notes, checks them per track, then writes them. */
const changeNotes = (
  project: Project,
  noteIds: readonly string[],
  change: (note: Note) => Note,
): CommandResult => {
  const located = locateNotes(project, noteIds)
  if ('missing' in located) return invalid(`Unknown note ${located.missing}`)
  const updated = located.found.map((l) => ({ ...l, next: change(l.note) }))

  const byTrack = new Map<Track, Note[]>()
  for (const u of updated) byTrack.set(u.track, [...(byTrack.get(u.track) ?? []), u.next])
  for (const [track, candidates] of byTrack) {
    const refused = checkPlacement(project, track, candidates)
    if (refused) return refused
  }

  return edit(project, (draft) => {
    for (const u of updated) {
      const notes = draft.tracks[u.trackIndex]?.notes
      const index = notes?.findIndex((n) => n.id === u.note.id) ?? -1
      if (notes && index >= 0) notes[index] = u.next
    }
  })
}

export const addNotes: Command<{ trackId: string; notes: readonly NewNote[] }> = (
  project,
  { trackId, notes },
  ctx,
) => {
  const trackIndex = project.tracks.findIndex((t) => t.id === trackId)
  const track = project.tracks[trackIndex]
  if (!track) return invalid(`Unknown track ${trackId}`)
  // Copy only note fields: a full Note passed in would otherwise keep its id, which
  // overlapsWith reads as a moved note and leaves out of the overlap check.
  const fresh: NewNote[] = notes.map(({ pitch, startTick, durationTicks, velocity, hand }) => ({
    pitch,
    startTick,
    durationTicks,
    velocity,
    hand,
  }))
  const refused = checkPlacement(project, track, fresh)
  if (refused) return refused
  const created = fresh.map((n) => ({ ...n, id: ctx.newId() }))
  return edit(
    project,
    (draft) => {
      draft.tracks[trackIndex]?.notes.push(...created)
    },
    created.map((n) => n.id),
  )
}

/** Adds copies of the notes, moved by the deltas. The originals count for overlaps. */
export const copyNotesBy: Command<{
  noteIds: readonly string[]
  deltaTick: number
  deltaPitch: number
}> = (project, { noteIds, deltaTick, deltaPitch }, ctx) => {
  const located = locateNotes(project, noteIds)
  if ('missing' in located) return invalid(`Unknown note ${located.missing}`)

  const byTrack = new Map<number, NewNote[]>()
  for (const { trackIndex, note } of located.found) {
    const { pitch, startTick, durationTicks, velocity, hand } = note
    const copy: NewNote = {
      pitch: pitch + deltaPitch,
      startTick: startTick + deltaTick,
      durationTicks,
      velocity,
      hand,
    }
    byTrack.set(trackIndex, [...(byTrack.get(trackIndex) ?? []), copy])
  }
  for (const [trackIndex, copies] of byTrack) {
    const track = project.tracks[trackIndex]
    const refused = track ? checkPlacement(project, track, copies) : null
    if (refused) return refused
  }

  const created = [...byTrack].map(([trackIndex, copies]) => ({
    trackIndex,
    notes: copies.map((n) => ({ ...n, id: ctx.newId() })),
  }))
  return edit(
    project,
    (draft) => {
      for (const { trackIndex, notes } of created) draft.tracks[trackIndex]?.notes.push(...notes)
    },
    created.flatMap((c) => c.notes.map((n) => n.id)),
  )
}

export const deleteNotes: Command<{ noteIds: readonly string[] }> = (project, { noteIds }) => {
  const located = locateNotes(project, noteIds)
  if ('missing' in located) return invalid(`Unknown note ${located.missing}`)
  const doomed = new Set(noteIds)
  return edit(project, (draft) => {
    for (const track of draft.tracks) {
      if (track.notes.some((n) => doomed.has(n.id))) {
        track.notes = track.notes.filter((n) => !doomed.has(n.id))
      }
    }
  })
}

export const moveNotes: Command<{
  noteIds: readonly string[]
  deltaTick: number
  deltaPitch: number
}> = (project, { noteIds, deltaTick, deltaPitch }) =>
  changeNotes(project, noteIds, (n) => ({
    ...n,
    startTick: n.startTick + deltaTick,
    pitch: n.pitch + deltaPitch,
  }))

export const resizeNotes: Command<{
  noteIds: readonly string[]
  edge: 'start' | 'end'
  deltaTick: number
}> = (project, { noteIds, edge, deltaTick }) =>
  changeNotes(project, noteIds, (n) =>
    edge === 'end'
      ? { ...n, durationTicks: n.durationTicks + deltaTick }
      : { ...n, startTick: n.startTick + deltaTick, durationTicks: n.durationTicks - deltaTick },
  )

export const setVelocity: Command<{ noteIds: readonly string[]; velocity: number }> = (
  project,
  { noteIds, velocity },
) =>
  isValidVelocity(velocity)
    ? changeNotes(project, noteIds, (n) => ({ ...n, velocity }))
    : invalid('Velocity must be a whole number from 1 to 127')

/**
 * Nudges every note by the same amount, each clamped on its own (the ▲▼ buttons). Notes
 * already at the limit are left out, so a nudge that changes nothing makes no patches
 * and so no undo step.
 */
export const changeVelocityBy: Command<{ noteIds: readonly string[]; delta: number }> = (
  project,
  { noteIds, delta },
) => {
  if (!Number.isInteger(delta)) return invalid('Velocity change must be a whole number')
  const located = locateNotes(project, noteIds)
  if ('missing' in located) return invalid(`Unknown note ${located.missing}`)
  const [min, max] = LIMITS.velocity
  const clamped = (v: number): number => Math.min(max, Math.max(min, v + delta))
  const changing = located.found.filter((l) => clamped(l.note.velocity) !== l.note.velocity)
  return changeNotes(
    project,
    changing.map((l) => l.note.id),
    (n) => ({ ...n, velocity: clamped(n.velocity) }),
  )
}

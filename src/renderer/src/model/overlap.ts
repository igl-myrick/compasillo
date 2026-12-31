// Same-pitch overlap detection (D10) and the repair used only for damaged files
// and MIDI import. Edits never repair: they are refused.
import { produce } from 'immer'
import type { NewNote, Note, Project } from './types'

type Span = Pick<Note, 'pitch' | 'startTick' | 'durationTicks'>

const end = (n: Span): number => n.startTick + n.durationTicks

/**
 * Notes grouped by pitch, each group sorted so that the note to trim comes first:
 * by start, then the shorter one, then the later one in array order.
 */
const sortedByPitch = <T extends Span>(notes: readonly T[]): { note: T; index: number }[][] => {
  const groups = new Map<number, { note: T; index: number }[]>()
  notes.forEach((note, index) => {
    const group = groups.get(note.pitch) ?? []
    group.push({ note, index })
    groups.set(note.pitch, group)
  })
  return [...groups.values()].map((group) =>
    group.sort(
      (a, b) =>
        a.note.startTick - b.note.startTick ||
        a.note.durationTicks - b.note.durationTicks ||
        b.index - a.index,
    ),
  )
}

/**
 * Which existing notes and which candidates collide. Candidates are checked against
 * each other too. Existing notes that share an ID with a candidate (moved notes) are
 * left out of `existing`.
 */
export const overlapsWith = (
  existing: readonly Note[],
  candidates: readonly NewNote[] | readonly Note[],
): { noteIds: string[]; candidateIndexes: number[] } => {
  const movedIds = new Set(candidates.flatMap((c) => ('id' in c ? [c.id] : [])))
  type Item = Span & { existingId?: string; candidateIndex?: number }
  const items: Item[] = [
    ...existing.filter((n) => !movedIds.has(n.id)).map((n) => ({ ...n, existingId: n.id })),
    ...candidates.map((c, candidateIndex) => ({
      pitch: c.pitch,
      startTick: c.startTick,
      durationTicks: c.durationTicks,
      candidateIndex,
    })),
  ]
  const hitIds = new Set<string>()
  const hitIndexes = new Set<number>()
  for (const group of sortedByPitch(items)) {
    const active: Item[] = []
    for (const { note: item } of group) {
      for (let k = active.length - 1; k >= 0; k--) {
        const other = active[k]
        if (!other) continue
        if (end(other) <= item.startTick) {
          active.splice(k, 1)
          continue
        }
        if (item.candidateIndex === undefined && other.candidateIndex === undefined) continue
        for (const hit of [item, other]) {
          if (hit.existingId !== undefined) hitIds.add(hit.existingId)
          if (hit.candidateIndex !== undefined) hitIndexes.add(hit.candidateIndex)
        }
      }
      active.push(item)
    }
  }
  return {
    noteIds: existing.filter((n) => hitIds.has(n.id)).map((n) => n.id),
    candidateIndexes: [...hitIndexes].sort((a, b) => a - b),
  }
}

/** The trims a list needs, by index: the new duration, or null when nothing would be left. */
export const overlapTrims = (notes: readonly Span[]): Map<number, number | null> => {
  const trims = new Map<number, number | null>()
  for (const group of sortedByPitch(notes)) {
    group.forEach(({ note, index }, i) => {
      const next = group[i + 1]?.note
      if (!next || next.startTick >= end(note)) return
      const newDuration = next.startTick - note.startTick
      trims.set(index, newDuration > 0 ? newDuration : null)
    })
  }
  return trims
}

export type OverlapRepair = {
  trackId: string
  noteId: string
  kind: 'trimmed' | 'removed'
  oldDurationTicks: number
  newDurationTicks: number | null
}

/**
 * Trims each earlier note to end where the next same-pitch note starts, removing it
 * when nothing would be left. Returns the same project when nothing overlaps.
 */
export const repairOverlaps = (
  project: Project,
): { project: Project; repairs: OverlapRepair[] } => {
  const repairs: OverlapRepair[] = []
  const trimsByTrack = project.tracks.map((track) => {
    const trims = overlapTrims(track.notes)
    for (const [index, newDurationTicks] of trims) {
      const note = track.notes[index]
      if (!note) continue
      repairs.push({
        trackId: track.id,
        noteId: note.id,
        kind: newDurationTicks === null ? 'removed' : 'trimmed',
        oldDurationTicks: note.durationTicks,
        newDurationTicks,
      })
    }
    return trims
  })
  if (repairs.length === 0) return { project, repairs }
  const repaired = produce(project, (draft) => {
    draft.tracks.forEach((track, t) => {
      const trims = trimsByTrack[t]
      if (!trims || trims.size === 0) return
      track.notes = (project.tracks[t]?.notes ?? []).flatMap((note, index) => {
        const durationTicks = trims.get(index)
        if (durationTicks === undefined) return [note]
        return durationTicks === null ? [] : [{ ...note, durationTicks }]
      })
    })
  })
  return { project: repaired, repairs }
}

// Same-pitch overlap detection (D10) and the repair used only for damaged files
// and, later, MIDI import. Edits never repair: they are refused.
import { produce } from 'immer'
import type { NewNote, Note, Project } from './types'

type Span = Pick<Note, 'pitch' | 'startTick' | 'durationTicks'>

const end = (n: Span): number => n.startTick + n.durationTicks

/**
 * Notes grouped by pitch, each group sorted so that the note to trim comes first:
 * by start, then the shorter one, then the later one in array order.
 */
const sortedByPitch = <T extends Span>(notes: readonly T[]): T[][] => {
  const groups = new Map<number, { note: T; index: number }[]>()
  notes.forEach((note, index) => {
    const group = groups.get(note.pitch) ?? []
    group.push({ note, index })
    groups.set(note.pitch, group)
  })
  return [...groups.values()].map((group) =>
    group
      .sort(
        (a, b) =>
          a.note.startTick - b.note.startTick ||
          a.note.durationTicks - b.note.durationTicks ||
          b.index - a.index,
      )
      .map((g) => g.note),
  )
}

export const findOverlaps = (
  notes: readonly Note[],
): Array<{ earlierId: string; laterId: string }> => {
  const pairs: Array<{ earlierId: string; laterId: string }> = []
  for (const group of sortedByPitch(notes)) {
    group.forEach((earlier, i) => {
      for (let j = i + 1; j < group.length; j++) {
        const later = group[j]
        if (!later || later.startTick >= end(earlier)) break
        pairs.push({ earlierId: earlier.id, laterId: later.id })
      }
    })
  }
  return pairs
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
    for (const item of group) {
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
  for (const track of project.tracks) {
    for (const group of sortedByPitch(track.notes)) {
      group.forEach((note, i) => {
        const next = group[i + 1]
        if (!next || next.startTick >= end(note)) return
        const newDuration = next.startTick - note.startTick
        repairs.push({
          trackId: track.id,
          noteId: note.id,
          kind: newDuration > 0 ? 'trimmed' : 'removed',
          oldDurationTicks: note.durationTicks,
          newDurationTicks: newDuration > 0 ? newDuration : null,
        })
      })
    }
  }
  if (repairs.length === 0) return { project, repairs }
  const repaired = produce(project, (draft) => {
    for (const r of repairs) {
      const track = draft.tracks.find((t) => t.id === r.trackId)
      if (!track) continue
      const index = track.notes.findIndex((n) => n.id === r.noteId)
      const note = track.notes[index]
      if (!note) continue
      if (r.newDurationTicks === null) track.notes.splice(index, 1)
      else note.durationTicks = r.newDurationTicks
    }
  })
  return { project: repaired, repairs }
}

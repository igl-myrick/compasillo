// Whole-project invariants the schema can't check (§4). Overlaps are not reported
// here: loading repairs them instead (overlap.ts).
import { LAYOUT_RANGES } from '@shared/constants'
import { isMeasureStart } from './time/meter'
import type { Project } from './types'

export type InvariantViolation = {
  invariant: 'pitch-in-layout' | 'marker-on-measure-start' | 'unique-note-ids' | 'unique-track-ids'
  detail: string
}

const duplicates = (ids: readonly string[]): string[] => {
  const seen = new Set<string>()
  const dupes = new Set<string>()
  for (const id of ids) (seen.has(id) ? dupes : seen).add(id)
  return [...dupes]
}

export const checkInvariants = (project: Project): InvariantViolation[] => {
  const violations: InvariantViolation[] = []
  const { low, high } = LAYOUT_RANGES[project.layout]
  const notes = project.tracks.flatMap((t) => t.notes)

  for (const note of notes) {
    if (note.pitch < low || note.pitch > high) {
      violations.push({
        invariant: 'pitch-in-layout',
        detail: `Note ${note.id} has pitch ${note.pitch}, outside the ${project.layout}-key layout`,
      })
    }
  }

  project.meterChanges.forEach((change, i) => {
    if (i > 0 && !isMeasureStart(project.meterChanges.slice(0, i), change.tick)) {
      violations.push({
        invariant: 'marker-on-measure-start',
        detail: `Meter change at tick ${change.tick} is not at a measure start`,
      })
    }
  })
  for (const change of project.keyChanges) {
    if (!isMeasureStart(project.meterChanges, change.tick)) {
      violations.push({
        invariant: 'marker-on-measure-start',
        detail: `Key change at tick ${change.tick} is not at a measure start`,
      })
    }
  }

  for (const id of duplicates(notes.map((n) => n.id))) {
    violations.push({
      invariant: 'unique-note-ids',
      detail: `Note ID ${id} is used more than once`,
    })
  }
  for (const id of duplicates(project.tracks.map((t) => t.id))) {
    violations.push({
      invariant: 'unique-track-ids',
      detail: `Track ID ${id} is used more than once`,
    })
  }
  return violations
}

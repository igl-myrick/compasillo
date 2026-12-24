// Whether the keyboard can change to a layout, and why not (D2: refuse and say where).
import { setLayout } from '../../model/commands/project'
import { positionAt } from '../../model/time/meter'
import type { Layout, Project } from '../../model/types'

export type LayoutBlockers = { noteIds: string[]; firstMeasure: number; lastMeasure: number }

/** The notes `layout` would leave outside, or null when it can be used. */
export const layoutBlockers = (project: Project, layout: Layout): LayoutBlockers | null => {
  // Asks the command itself, so the drawer can't disagree with it. It makes no notes.
  const result = setLayout(project, { layout }, { newId: () => '' })
  if (result.ok || result.reason !== 'out-of-range') return null
  const ids = new Set(result.noteIds)
  let first = Infinity
  let last = 0
  for (const track of project.tracks) {
    for (const note of track.notes) {
      if (!ids.has(note.id)) continue
      first = Math.min(first, note.startTick)
      last = Math.max(last, note.startTick)
    }
  }
  return {
    noteIds: result.noteIds,
    firstMeasure: positionAt(project.meterChanges, first).measure,
    lastMeasure: positionAt(project.meterChanges, last).measure,
  }
}

export const blockerText = (b: LayoutBlockers, layout: Layout): string => {
  const notes = b.noteIds.length === 1 ? '1 note is' : `${String(b.noteIds.length)} notes are`
  const where =
    b.firstMeasure === b.lastMeasure
      ? `measure ${String(b.firstMeasure)}`
      : `measures ${String(b.firstMeasure)}–${String(b.lastMeasure)}`
  return `${notes} outside ${String(layout)} keys (${where}).`
}

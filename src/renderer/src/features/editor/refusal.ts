// Turns a refused edit into the short message shown beside the pointer or selection
// (UI_SPEC §6.5), and holds the flash that keyboard edits use to show the same refusal.
import type { CommandResult } from '../../model/commands/types'
import { spellPitch } from '../../model/keys'
import type { Project } from '../../model/types'

/** The last key change at or before a tick; the first one covers the start. */
const keyAt = (project: Project, tick: number): Project['keyChanges'][number] | undefined => {
  let found = project.keyChanges[0]
  for (const change of project.keyChanges) {
    if (change.tick <= tick && (!found || change.tick >= found.tick)) found = change
  }
  return found
}

/**
 * MIDI 60 is C4. A spelling can cross the octave boundary: B♯ is the pitch class 0 of
 * the next octave up, C♭ is pitch class 11 of the one below.
 */
const octaveOf = (pitch: number, name: string): number => {
  const octave = Math.floor(pitch / 12) - 1
  if (name.startsWith('B♯')) return octave - 1
  if (name.startsWith('C♭')) return octave + 1
  return octave
}

/**
 * `movedIds` are the notes the edit itself changes: a refusal lists them next to the
 * existing notes they hit, and the message names a note that was hit.
 */
export const refusalMessage = (
  project: Project,
  result: CommandResult,
  movedIds: readonly string[] = [],
): string | null => {
  if (result.ok) return null
  if (result.reason === 'out-of-range') return 'Outside the keyboard'
  if (result.reason !== 'overlap') return null
  const notes = project.tracks.flatMap((t) => t.notes)
  const byId = new Map(notes.map((n) => [n.id, n]))
  const hitIds = result.noteIds.filter((id) => !movedIds.includes(id))
  const hit = byId.get(hitIds[0] ?? result.noteIds[0] ?? '')
  if (!hit) return null
  const key = keyAt(project, hit.startTick)
  const name = key ? spellPitch(hit.pitch, key) : '?'
  return `Would overlap another ${name}${String(octaveOf(hit.pitch, name))}`
}

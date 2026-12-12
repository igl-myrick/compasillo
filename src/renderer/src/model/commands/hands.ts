// Hand commands (D16). Hands never affect overlap, so no placement checks.
import { edit } from '../immer'
import type { Hand, Project } from '../types'
import { locateNotes } from './notes'
import { invalid, type Command, type CommandResult } from './types'

const setHands = (
  project: Project,
  noteIds: readonly string[],
  handFor: (note: { pitch: number; hand: Hand }) => Hand,
): CommandResult => {
  const located = locateNotes(project, noteIds)
  if ('missing' in located) return invalid(`Unknown note ${located.missing}`)
  const ids = new Set(noteIds)
  return edit(project, (draft) => {
    for (const track of draft.tracks) {
      for (const note of track.notes) if (ids.has(note.id)) note.hand = handFor(note)
    }
  })
}

export const assignHand: Command<{ noteIds: readonly string[]; hand: Hand }> = (
  project,
  { noteIds, hand },
) => setHands(project, noteIds, () => hand)

/** Below `pitch` → left, otherwise right. */
export const splitByPitch: Command<{ noteIds: readonly string[]; pitch: number }> = (
  project,
  { noteIds, pitch },
) => setHands(project, noteIds, (n) => (n.pitch < pitch ? 'left' : 'right'))

/** Left ↔ right. Unassigned notes stay unassigned. */
export const flipHands: Command<{ noteIds: readonly string[] }> = (project, { noteIds }) =>
  setHands(project, noteIds, ({ hand }) =>
    hand === 'left' ? 'right' : hand === 'right' ? 'left' : null,
  )

// The in-app clipboard (D23). Paste places the earliest copied note at the target
// tick and never changes pitches.
import type { Hand, Project } from '../types'
import { addNotes, locateNotes } from './notes'
import type { Command } from './types'

export type ClipboardNote = {
  offsetTick: number
  pitch: number
  durationTicks: number
  velocity: number
  hand: Hand
}

/** Unknown IDs are skipped. Ordered by start, then pitch. */
export const copyNotes = (project: Project, noteIds: readonly string[]): ClipboardNote[] => {
  const notes = noteIds.flatMap((id) => {
    const located = locateNotes(project, [id])
    return 'found' in located ? located.found.map((l) => l.note) : []
  })
  const earliest = Math.min(...notes.map((n) => n.startTick))
  return notes
    .sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch)
    .map((n) => ({
      offsetTick: n.startTick - earliest,
      pitch: n.pitch,
      durationTicks: n.durationTicks,
      velocity: n.velocity,
      hand: n.hand,
    }))
}

export const pasteNotes: Command<{
  trackId: string
  clipboard: readonly ClipboardNote[]
  atTick: number
}> = (project, { trackId, clipboard, atTick }, ctx) =>
  addNotes(
    project,
    {
      trackId,
      notes: clipboard.map(({ offsetTick, ...rest }) => ({
        ...rest,
        startTick: atTick + offsetTick,
      })),
    },
    ctx,
  )

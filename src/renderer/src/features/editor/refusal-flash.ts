// Shows a refused edit that had no drag (keyboard moves, duplicate, paste): the notes
// it would hit flash a danger outline for a second and a short message appears near
// the selection (UI_SPEC §6.5). Plain module state, not React or Zustand state: the
// canvas reads it in its draw loop and subscribes to know when to start and stop.
import type { CommandResult } from '../../model/commands/types'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { refusalMessage } from './refusal'

export const FLASH_MS = 1000

export type RefusalFlash = {
  ids: ReadonlySet<string>
  message: string | null
  /** Where the message goes; only the selection exists so far. */
  near: 'selection'
  /** A performance.now() time. */
  until: number
}

let current: RefusalFlash | null = null
const listeners = new Set<() => void>()

export const getRefusalFlash = (): RefusalFlash | null => current

export const subscribeRefusalFlash = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const notify = (): void => {
  for (const listener of listeners) listener()
}

export const clearRefusalFlash = (): void => {
  if (!current) return
  current = null
  notify()
}

/**
 * Call when an edit on the current selection was refused and no drag is showing why.
 * Does nothing for a result that is ok. `near` is where the message goes; only the
 * selection exists so far.
 */
export const flashRefusal = (result: CommandResult, near: 'selection'): void => {
  if (result.ok) return
  const project = useProjectStore.getState().project
  if (!project) return
  const selection = useSelectionStore.getState().selection
  const hits =
    result.reason === 'overlap' || result.reason === 'out-of-range'
      ? result.noteIds.filter((id) => !selection.includes(id))
      : []
  // With nothing hit (out of range, or invalid) the selection itself is what flashes.
  const ids = new Set(hits.length > 0 ? hits : selection)
  current = {
    ids,
    message: refusalMessage(project, result, selection),
    near,
    until: performance.now() + FLASH_MS,
  }
  notify()
}

/**
 * The notes the refusal message sits beside: the selection, or with nothing selected
 * (the usual paste: click an empty spot, then paste) the notes the flash outlines.
 */
export const messageAnchorIds = (
  selection: readonly string[],
  flashIds: ReadonlySet<string>,
): ReadonlySet<string> => (selection.length > 0 ? new Set(selection) : flashIds)

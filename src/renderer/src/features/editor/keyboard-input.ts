// The on-screen keyboard as a source of played notes. The pointer holds one key at most.
import { DEFAULT_VELOCITY } from '@shared/constants'
import type { NoteInput, NoteInputListener } from '../../audio/note-input'

export interface KeyboardInput extends NoteInput {
  /** Holds this key instead of the last one; null lets go. */
  hold: (pitch: number | null) => void
  held: () => number | null
}

export const createKeyboardInput = (): KeyboardInput => {
  const listeners = new Set<NoteInputListener>()
  let held: number | null = null
  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    held: () => held,
    hold: (pitch) => {
      if (pitch === held) return
      const last = held
      held = pitch
      for (const l of listeners) {
        if (last !== null) l.noteOff(last)
        if (pitch !== null) l.noteOn(pitch, DEFAULT_VELOCITY)
      }
    },
  }
}

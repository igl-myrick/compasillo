// Where notes played by hand come from (ARCHITECTURE_SPEC D24, §7): the on-screen
// keyboard now, a MIDI keyboard later. A source only says which keys go down and up.
export type NoteInputListener = {
  noteOn: (pitch: number, velocity: number) => void
  noteOff: (pitch: number) => void
}

// Function properties, not methods, so they can be passed around unbound.
export interface NoteInput {
  /** Returns a function that stops listening. */
  subscribe: (listener: NoteInputListener) => () => void
}

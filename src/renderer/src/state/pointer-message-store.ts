// The short label near the pointer or selection: why an edit is refused, or what a
// hovered tempo notch is. React renders it, so the
// editor sets it only when its text or position changes, never per frame.
import { create } from 'zustand'
import type { LabelPart } from '../render/markers'

export type PointerMessage = {
  text: string
  x: number
  y: number
  /** The same text with its music symbols. Only a hint has them, never a refusal. */
  hint?: readonly LabelPart[]
}

interface PointerMessageState {
  message: PointerMessage | null
  setMessage(message: PointerMessage | null): void
}

export const usePointerMessageStore = create<PointerMessageState>()((set, get) => ({
  message: null,
  setMessage: (next) => {
    const current = get().message
    if (current === next) return
    if (
      current &&
      next &&
      current.text === next.text &&
      current.x === next.x &&
      current.y === next.y
    ) {
      return
    }
    set({ message: next })
  },
}))

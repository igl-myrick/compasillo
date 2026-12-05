// The short refusal label near the pointer or selection. React renders it, so the
// editor sets it only when its text or position changes, never per frame.
import { create } from 'zustand'

export type PointerMessage = { text: string; x: number; y: number }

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

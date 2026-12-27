// Tells the start screen that a recent file has a new picture. Pictures are drawn after a
// save or an open has finished, so the list may already be on screen by then.
import { create } from 'zustand'

interface ThumbnailState {
  /** Goes up each time one is saved. */
  version: number
  saved(): void
}

export const useThumbnailStore = create<ThumbnailState>()((set) => ({
  version: 0,
  saved: () => {
    set((s) => ({ version: s.version + 1 }))
  },
}))

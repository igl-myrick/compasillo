// Follow Playhead (UI_SPEC §6.5): while music plays, the Editor's view moves with it.
// The moving scroll is worked out for each frame and kept out of the view store, so
// nothing in React or the menus runs per frame; the store gets the place at the end.
import { create } from 'zustand'
import { followScroll, type ViewState } from '../render/viewport'
import { playback, usePlaybackStore } from './playback'
import { useViewStore } from './view-store'

export const useFollowStore = create<{ on: boolean; toggle: () => void }>()((set, get) => ({
  on: true,
  toggle: () => {
    // Read before the switch, while the followed place still counts.
    settleView()
    held = false
    set({ on: !get().on })
  },
}))

/** Scrolled by hand since playback started, so the view stays there until the next play. */
let held = false
/** Where following has moved the view to; null when the view store is up to date. */
let scrollTick: number | null = null

/** The Editor's view for this frame. Drawing and pointer hit-testing both use it. */
export const liveView = (frameTimeMs?: number): ViewState => {
  const view = useViewStore.getState()
  const { orientation, pxPerTick, pitchScrollPx, canvasLayout } = view
  const stored = { orientation, pxPerTick, pitchScrollPx, scrollTick: view.scrollTick }
  const following =
    usePlaybackStore.getState().status === 'playing' && useFollowStore.getState().on && !held
  if (!following || !canvasLayout) return stored
  scrollTick = followScroll(
    { ...stored, scrollTick: scrollTick ?? stored.scrollTick },
    canvasLayout,
    playback.positionTick(frameTimeMs),
  )
  return { ...stored, scrollTick }
}

/** Writes the followed place to the view store: call it before changing the view. */
export const settleView = (): void => {
  if (scrollTick === null) return
  const place = scrollTick
  scrollTick = null
  useViewStore.setState({ scrollTick: place })
}

/** The view stays where it is until the next play. */
export const stopFollowing = (): void => {
  settleView()
  held = usePlaybackStore.getState().status === 'playing'
}

usePlaybackStore.subscribe((s, prev) => {
  if (s.status === prev.status) return
  if (s.status === 'playing') {
    held = false
    return
  }
  // The playhead moved on since the last frame drawn; end exactly on it.
  const { canvasLayout } = useViewStore.getState()
  if (scrollTick !== null && canvasLayout) {
    scrollTick = followScroll(
      { ...useViewStore.getState(), scrollTick },
      canvasLayout,
      playback.positionTick(),
    )
  }
  settleView()
})

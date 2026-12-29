// Preferences remembered between launches (D21). Main owns the settings file; the
// renderer applies it once at startup and sends each change back.
import { create } from 'zustand'
import type { PreloadApi } from '@shared/ipc'
import type { SettingsPatch, SettingsView } from '@shared/settings-schema'
import { useAudioStore } from './audio'
import { useViewStore } from './view-store'

interface SettingsStore {
  /** The Editor's non-color hand cue (UI_SPEC §6.5). */
  handSideBars: boolean
  showcaseAutoplay: boolean
  recent: SettingsView['recent']
  /** The user's own soundfont; null for the built-in one. */
  soundfont: SettingsView['soundfont']
  setHandSideBars(on: boolean): void
  setShowcaseAutoplay(on: boolean): void
  applyView(view: SettingsView): void
}

export const useSettingsStore = create<SettingsStore>()((set) => ({
  handSideBars: false,
  showcaseAutoplay: false,
  recent: [],
  soundfont: null,
  setHandSideBars: (handSideBars) => {
    set({ handSideBars })
  },
  setShowcaseAutoplay: (showcaseAutoplay) => {
    set({ showcaseAutoplay })
  },
  applyView: (view) => {
    set({
      handSideBars: view.handSideBars,
      showcaseAutoplay: view.showcaseAutoplay,
      recent: view.recent,
      soundfont: view.soundfont,
    })
  },
}))

/** The remembered preferences as they stand in the stores. */
const current = () => ({
  grid: useViewStore.getState().grid,
  snap: useViewStore.getState().snap,
  auditionNotes: useAudioStore.getState().previewNotes,
  handSideBars: useSettingsStore.getState().handSideBars,
  showcaseAutoplay: useSettingsStore.getState().showcaseAutoplay,
})

// What main last saw. A store change that matches it (main's own view being applied,
// or a setter called with the same value) sends nothing.
let known = current()

/** Puts main's settings into the stores. The new-note length is left alone. */
export const applySettingsView = (view: SettingsView): void => {
  known = {
    grid: view.grid,
    snap: view.snap,
    auditionNotes: view.auditionNotes,
    handSideBars: view.handSideBars,
    showcaseAutoplay: view.showcaseAutoplay,
  }
  useViewStore.setState({ grid: view.grid, snap: view.snap })
  useAudioStore.setState({ previewNotes: view.auditionNotes })
  useSettingsStore.getState().applyView(view)
}

/** Sends each remembered preference to main when it changes. Returns a stop function. */
export const startSettingsSync = (api: Pick<PreloadApi, 'updateSettings'>): (() => void) => {
  known = current()
  const push = (): void => {
    const now = current()
    const patch: SettingsPatch = {}
    if (now.grid !== known.grid) patch.grid = now.grid
    if (now.snap !== known.snap) patch.snap = now.snap
    if (now.auditionNotes !== known.auditionNotes) patch.auditionNotes = now.auditionNotes
    if (now.handSideBars !== known.handSideBars) patch.handSideBars = now.handSideBars
    if (now.showcaseAutoplay !== known.showcaseAutoplay) {
      patch.showcaseAutoplay = now.showcaseAutoplay
    }
    if (Object.keys(patch).length === 0) return
    known = now
    api.updateSettings(patch).then(
      (view) => {
        useSettingsStore.setState({ recent: view.recent })
      },
      () => {
        // The settings file couldn't be written. The choice still holds for this
        // session; it just won't be remembered, which isn't worth interrupting for.
      },
    )
  }
  const offView = useViewStore.subscribe(push)
  const offAudio = useAudioStore.subscribe(push)
  const offSettings = useSettingsStore.subscribe(push)
  return () => {
    offView()
    offAudio()
    offSettings()
  }
}

import { create } from 'zustand'
import type { AppPlatform } from '@shared/ipc'

export type Screen = 'start' | 'editor'
export type DialogId = 'newArrangement' | 'settings'
export type DrawerId = 'shortcuts'

interface UiState {
  screen: Screen
  dialog: DialogId | null
  drawer: DrawerId | null
  /** From main at startup; never guessed from the user agent. */
  platform: AppPlatform
  version: string
  /** The user's keyboard-layout labels, by `KeyboardEvent.code`. */
  keyLabels: Readonly<Record<string, string>>
  /** A pointer gesture on the note canvas is in progress; floating UI hides meanwhile. */
  gestureActive: boolean
  /** A one-line notice at the top of the editor, e.g. after a file was repaired. */
  banner: string | null
  /** Split by pitch is open at this pitch (UI_SPEC §6.6). */
  split: { pitch: number } | null
  setScreen(screen: Screen): void
  openDialog(dialog: DialogId): void
  closeDialog(): void
  toggleDrawer(drawer: DrawerId): void
  closeDrawer(): void
  setAppInfo(info: { platform: AppPlatform; version: string }): void
  setKeyLabels(labels: Readonly<Record<string, string>>): void
  setGestureActive(active: boolean): void
  showBanner(text: string): void
  dismissBanner(): void
  openSplit(pitch: number): void
  setSplitPitch(pitch: number): void
  closeSplit(): void
}

export const useUiStore = create<UiState>()((set) => ({
  screen: 'start',
  dialog: null,
  drawer: null,
  platform: 'win32',
  version: '',
  keyLabels: {},
  gestureActive: false,
  banner: null,
  split: null,
  setScreen: (screen) => {
    set(
      screen === 'start'
        ? { screen, drawer: null, banner: null, split: null }
        : { screen, drawer: null, split: null },
    )
  },
  openDialog: (dialog) => {
    set({ dialog })
  },
  closeDialog: () => {
    set({ dialog: null })
  },
  toggleDrawer: (drawer) => {
    set((s) => ({ drawer: s.drawer === drawer ? null : drawer, split: null }))
  },
  closeDrawer: () => {
    set({ drawer: null })
  },
  setAppInfo: ({ platform, version }) => {
    set({ platform, version })
  },
  setKeyLabels: (keyLabels) => {
    set({ keyLabels })
  },
  setGestureActive: (gestureActive) => {
    set({ gestureActive })
  },
  showBanner: (banner) => {
    set({ banner })
  },
  dismissBanner: () => {
    set({ banner: null })
  },
  openSplit: (pitch) => {
    // One floating panel at a time: the split replaces an open drawer.
    set({ split: { pitch }, drawer: null })
  },
  setSplitPitch: (pitch) => {
    set((s) => (s.split ? { split: { pitch } } : {}))
  },
  closeSplit: () => {
    set({ split: null })
  },
}))

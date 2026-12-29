import { create } from 'zustand'
import type { AppPlatform } from '@shared/ipc'
import type { ImportReport } from '../midi/import-midi'
import type { Rect } from '../render/transform'

export type Screen = 'start' | 'editor' | 'showcase'
/** The screen Showcase was opened from, and goes back to. */
export type ShowcaseFrom = 'editor' | 'start'
export type DialogId = 'newArrangement' | 'settings' | 'goToMeasure' | 'credits'
export type DrawerId = 'project' | 'look' | 'shortcuts'

/**
 * A tab popup or a marker editor (UI_SPEC §7.1–7.4), anchored to a rect in the
 * stage's CSS px that the canvas worked out when it opened.
 */
export type MarkerPopover =
  | { kind: 'tab'; measure: number; tick: number; anchor: Rect }
  | {
      kind: 'tempo' | 'meter' | 'key'
      tick: number
      measure: number
      existing: boolean
      anchor: Rect
    }

/**
 * What floats over the canvas. One at a time: a drawer, Split by pitch (UI_SPEC §6.6), or
 * a marker's popover.
 */
export type Panel =
  | { kind: 'drawer'; drawer: DrawerId }
  | { kind: 'split'; pitch: number }
  | { kind: 'marker'; popover: MarkerPopover }

interface UiState {
  screen: Screen
  showcaseFrom: ShowcaseFrom
  /** As main last reported it. */
  fullScreen: boolean
  dialog: DialogId | null
  /** Read it through openDrawerOf, splitOf or markerPopoverOf. */
  panel: Panel | null
  /** From main at startup; never guessed from the user agent. */
  platform: AppPlatform
  version: string
  /** The user's keyboard-layout labels, by `KeyboardEvent.code`. */
  keyLabels: Readonly<Record<string, string>>
  /** A pointer gesture on the note canvas is in progress; floating UI hides meanwhile. */
  gestureActive: boolean
  /** A one-line notice at the top of the editor, e.g. after a file was repaired. */
  banner: string | null
  /** What a MIDI import changed; shown in the banner's place, never beside it. */
  importReport: ImportReport | null
  setScreen(screen: Screen): void
  /** Only shows it; open-showcase.ts sets up playback. */
  openShowcase(from: ShowcaseFrom): void
  setFullScreen(on: boolean): void
  /** Closes a popover under it, which would otherwise take the dialog's Esc. */
  openDialog(dialog: DialogId): void
  closeDialog(): void
  toggleDrawer(drawer: DrawerId): void
  setAppInfo(info: { platform: AppPlatform; version: string }): void
  setKeyLabels(labels: Readonly<Record<string, string>>): void
  setGestureActive(active: boolean): void
  showBanner(text: string): void
  showImportReport(report: ImportReport): void
  /** Dismisses the import report too. */
  dismissBanner(): void
  openSplit(pitch: number): void
  setSplitPitch(pitch: number): void
  openMarkerPopover(p: MarkerPopover): void
  /** Closes the open panel if it is of this kind. */
  closePanel(kind: Panel['kind']): void
}

export const useUiStore = create<UiState>()((set) => ({
  screen: 'start',
  showcaseFrom: 'editor',
  fullScreen: false,
  dialog: null,
  panel: null,
  platform: 'win32',
  version: '',
  keyLabels: {},
  gestureActive: false,
  banner: null,
  importReport: null,
  setScreen: (screen) => {
    set(
      screen === 'start'
        ? { screen, panel: null, banner: null, importReport: null }
        : { screen, panel: null },
    )
  },
  openShowcase: (showcaseFrom) => {
    set({ screen: 'showcase', showcaseFrom, panel: null, dialog: null })
  },
  setFullScreen: (fullScreen) => {
    set({ fullScreen })
  },
  openDialog: (dialog) => {
    set((s) => ({ dialog, panel: s.panel?.kind === 'drawer' ? s.panel : null }))
  },
  closeDialog: () => {
    set({ dialog: null })
  },
  toggleDrawer: (drawer) => {
    set((s) => ({ panel: openDrawerOf(s) === drawer ? null : { kind: 'drawer', drawer } }))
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
    set({ banner, importReport: null })
  },
  showImportReport: (importReport) => {
    set({ importReport, banner: null })
  },
  dismissBanner: () => {
    set({ banner: null, importReport: null })
  },
  openSplit: (pitch) => {
    set({ panel: { kind: 'split', pitch } })
  },
  setSplitPitch: (pitch) => {
    set((s) => (s.panel?.kind === 'split' ? { panel: { kind: 'split', pitch } } : {}))
  },
  openMarkerPopover: (popover) => {
    set({ panel: { kind: 'marker', popover } })
  },
  closePanel: (kind) => {
    set((s) => (s.panel?.kind === kind ? { panel: null } : {}))
  },
}))

type PanelState = Pick<UiState, 'panel'>

export const openDrawerOf = ({ panel }: PanelState): DrawerId | null =>
  panel?.kind === 'drawer' ? panel.drawer : null

export const splitOf = ({ panel }: PanelState): { pitch: number } | null =>
  panel?.kind === 'split' ? panel : null

export const markerPopoverOf = ({ panel }: PanelState): MarkerPopover | null =>
  panel?.kind === 'marker' ? panel.popover : null

/** Something modal is open: a dialog, or the meter editor, which is a dialog too. */
export const commandsBlocked = (s: Pick<UiState, 'dialog' | 'panel'>): boolean =>
  s.dialog !== null || markerPopoverOf(s)?.kind === 'meter'

// View state: orientation, zoom, scroll and grid. Thin wrappers over render/viewport.
// The time zoom is shared by both views, so switching keeps your place.
import { create } from 'zustand'
import { LAYOUT_RANGES } from '@shared/constants'
import { DEFAULT_GRID, GRID_TICKS, type GridId, type GridSetting } from '../model/grid'
import type { Project } from '../model/types'
import type { Orientation } from '../render/transform'
import {
  DEFAULT_PX_PER_TICK,
  centerPitchScroll,
  clampPitchScroll,
  layoutCanvas,
  scrollPitchBy,
  scrollTimeBy,
  timeExtentPx,
  zoomAt,
  zoomToFit,
  type CanvasLayout,
  type ViewState,
} from '../render/viewport'
import { useProjectStore } from './project-store'

type Size = { width: number; height: number }

interface ViewStore extends ViewState {
  grid: GridId
  snap: boolean
  setGrid(grid: GridId): void
  toggleSnap(): void
  gridSetting(): GridSetting
  /** Set by a resize; null means one grid value (UI_SPEC §6.3). Session only. */
  newNoteTicks: number | null
  setNewNoteTicks(ticks: number): void
  newNoteLength(): number
  canvasSize: Size
  canvasLayout: CanvasLayout | null
  setCanvasSize(size: Size): void
  resetForProject(project: Project): void
  zoomBy(factor: number, anchorPx?: number): void
  zoomFit(): void
  scrollTime(px: number): void
  scrollPitch(px: number): void
  setOrientation(orientation: Orientation): void
}

const project = (): Project | null => useProjectStore.getState().project

const layoutFor = (orientation: Orientation, size: Size, p: Project | null): CanvasLayout | null =>
  p ? layoutCanvas(orientation, size, LAYOUT_RANGES[p.layout]) : null

const viewState = (s: ViewState): ViewState => ({
  orientation: s.orientation,
  pxPerTick: s.pxPerTick,
  scrollTick: s.scrollTick,
  pitchScrollPx: s.pitchScrollPx,
})

export const useViewStore = create<ViewStore>()((set, get) => ({
  orientation: 'falling',
  pxPerTick: DEFAULT_PX_PER_TICK,
  scrollTick: 0,
  pitchScrollPx: 0,
  grid: DEFAULT_GRID,
  snap: true,
  newNoteTicks: null,
  canvasSize: { width: 0, height: 0 },
  canvasLayout: null,

  setGrid: (grid) => {
    // Any pick resets the new-note length, even of the current value: it's the way back
    // to one grid value after a resize.
    set({ grid, newNoteTicks: null })
  },
  toggleSnap: () => {
    set({ snap: !get().snap })
  },
  gridSetting: () => (get().snap ? get().grid : 'none'),
  setNewNoteTicks: (newNoteTicks) => {
    set({ newNoteTicks })
  },
  newNoteLength: () => get().newNoteTicks ?? GRID_TICKS[get().grid],

  setCanvasSize: (canvasSize) => {
    const s = get()
    const canvasLayout = layoutFor(s.orientation, canvasSize, project())
    set({
      canvasSize,
      canvasLayout,
      pitchScrollPx: canvasLayout ? clampPitchScroll(s.pitchScrollPx, canvasLayout) : 0,
    })
  },

  resetForProject: (p) => {
    set({
      orientation: 'falling',
      pxPerTick: DEFAULT_PX_PER_TICK,
      scrollTick: 0,
      pitchScrollPx: 0,
      newNoteTicks: null,
      // grid and snap are app-wide choices, so they survive opening another project
      canvasLayout: layoutFor('falling', get().canvasSize, p),
    })
  },

  zoomBy: (factor, anchorPx) => {
    const p = project()
    const s = get()
    if (!p) return
    const anchor =
      anchorPx ?? (s.canvasLayout ? timeExtentPx(s.orientation, s.canvasLayout) / 2 : 0)
    set(zoomAt(viewState(s), factor, anchor, p))
  },

  zoomFit: () => {
    const p = project()
    const s = get()
    if (!p || !s.canvasLayout) return
    set(zoomToFit(viewState(s), p, s.canvasLayout))
  },

  scrollTime: (px) => {
    const p = project()
    if (!p) return
    set(scrollTimeBy(viewState(get()), px, p))
  },

  scrollPitch: (px) => {
    const s = get()
    if (!s.canvasLayout) return
    set(scrollPitchBy(viewState(s), px, s.canvasLayout))
  },

  setOrientation: (orientation) => {
    const s = get()
    if (s.orientation === orientation) return
    const p = project()
    const canvasLayout = layoutFor(orientation, s.canvasSize, p)
    set({
      orientation,
      canvasLayout,
      pitchScrollPx:
        orientation === 'roll' && p && canvasLayout ? centerPitchScroll(p, canvasLayout) : 0,
    })
  },
}))

// The drawing seam (D9): React and the editor talk to a Renderer, never to a canvas
// API, so a WebGL implementation can replace Canvas 2D later.
import type { GridId } from '../model/grid'
import type { Project } from '../model/types'
import type { MarkerLabel } from './markers'
import type { EditorOverlay } from './overlay'
import type { ShowcaseTimeline } from './showcase-timeline'
import type { Theme } from './tokens'
import type { ViewParams } from './transform'
import type { CanvasLayout } from './viewport'

export type FrameInput = {
  project: Project
  view: ViewParams
  layout: CanvasLayout
  grid: GridId
  /** How long a double-click's note would be; the insertion cell shows it. */
  newNoteTicks: number
  theme: Theme
  overlay: EditorOverlay
  /** The accessibility hand cue: a dark bar on each note's hand side (UI_SPEC §6.5). */
  handBars: boolean
  /** Null draws none. */
  playheadTick: number | null
}

export type ShowcaseFrame = {
  project: Project
  layout: CanvasLayout
  theme: Theme
  tick: number
  timeline: ShowcaseTimeline
}

export interface Renderer {
  /** `cssSize` is the canvas's size in CSS pixels. */
  resize(cssSize: { width: number; height: number }, dpr: number): void
  draw(frame: FrameInput): void
  drawShowcase(frame: ShowcaseFrame): void
  /** A change label's drawn width in CSS px, for hit-testing what's on screen. */
  measureLabel(label: MarkerLabel): number
  dispose(): void
}

/** Only what the renderer uses, so tests can record it without a DOM. */
export type DrawContext = Pick<
  CanvasRenderingContext2D,
  | 'setTransform'
  | 'clearRect'
  | 'fillRect'
  | 'fillText'
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'stroke'
  | 'createLinearGradient'
  | 'createRadialGradient'
  | 'save'
  | 'restore'
  | 'rect'
  | 'roundRect'
  | 'fill'
  | 'strokeRect'
  | 'setLineDash'
  | 'clip'
  | 'translate'
  | 'scale'
  | 'measureText'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'font'
  | 'globalAlpha'
  | 'textBaseline'
  | 'textAlign'
>

export type CanvasLike = {
  width: number
  height: number
  getContext(id: '2d'): DrawContext | null
}

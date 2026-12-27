// The start screen's picture of a recent file: the arrangement's opening in the falling
// view, as the first note reaches the keyboard (UI_SPEC §5).
import { LAYOUT_RANGES } from '@shared/constants'
import type { Project } from '../../model/types'
import { createCanvas2DRenderer } from '../../render/canvas2d/canvas2d-renderer'
import { keyboardPitchAxis } from '../../render/pitch-axis'
import type { ShowcaseFrame } from '../../render/renderer'
import { showcaseTimeline } from '../../render/showcase-timeline'
import { noteIndexOf } from '../../render/sounding'
import { buildTheme } from '../../render/tokens'
import { whiteKeyCount } from '../../render/viewport'

/** Shown at a third of this. Drawn large rather than scaled up, or the lines between keys are too thick. */
const SIZE = { width: 216, height: 144 }
const KEYBOARD_SHARE = 0.25
const MIDDLE_C = 60

const octaveStart = (pitch: number): number => pitch - (pitch % 12)

/** Whole octaves, so few enough keys that the notes stay visible at this size. */
const rangeAround = (pitches: readonly number[]): { low: number; high: number } => {
  const used = pitches.length > 0 ? pitches : [MIDDLE_C]
  let low = octaveStart(Math.min(...used))
  let end = octaveStart(Math.max(...used)) + 12
  if (end - low < 24) {
    if (low > 0) low -= 12
    else end += 12
  }
  return { low, high: Math.min(LAYOUT_RANGES[128].high, end - 1) }
}

export const thumbnailFrame = (
  original: Project,
  { width, height }: { width: number; height: number },
): ShowcaseFrame => {
  const project: Project = {
    ...original,
    showcase: {
      ...original.showcase,
      titleCard: false,
      noteNames: false,
      guideLines: false,
      handBars: false,
      effect: 'none',
    },
  }
  const timeline = showcaseTimeline(project)
  const starts = project.tracks.flatMap((t) => t.notes.map((n) => n.startTick))
  const tick = starts.reduce((a, b) => Math.min(a, b), starts[0] ?? 0)
  const onScreen = noteIndexOf(project).visible(tick, tick + timeline.fallTicks)
  const range = rangeAround(onScreen.map((n) => n.pitch))
  // The Editor's keyboard has a minimum height that would fill a picture this small.
  const keys = Math.round(height * KEYBOARD_SHARE)
  return {
    project,
    layout: {
      noteArea: { x: 0, y: 0, width, height: height - keys },
      keyboard: { x: 0, y: height - keys, width, height: keys },
      pitch: keyboardPitchAxis(range, width / whiteKeyCount(range)),
    },
    theme: buildTheme(project.tracks[0]?.handColors),
    tick,
    timeline,
  }
}

/** Waits until the app is idle, so drawing never delays a save or an open. */
const idle = (): Promise<void> =>
  new Promise((resolve) => {
    requestIdleCallback(
      () => {
        resolve()
      },
      { timeout: 2000 },
    )
  })

/** A PNG, or null if the canvas couldn't make one. */
export const renderThumbnail = async (project: Project): Promise<Uint8Array | null> => {
  await idle()
  const canvas = document.createElement('canvas')
  const renderer = createCanvas2DRenderer(canvas)
  renderer.resize(SIZE, 1)
  renderer.drawShowcase(thumbnailFrame(project, SIZE))
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png')
  })
  renderer.dispose()
  return blob && new Uint8Array(await blob.arrayBuffer())
}

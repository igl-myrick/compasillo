// A Showcase frame (UI_SPEC §9). It depends only on the project and the position, never
// on earlier frames (D20), so seeking and pausing always show the right picture.
import type { Note } from '../../model/types'
import type { DrawContext, ShowcaseFrame } from '../renderer'
import { isBlackKey } from '../pitch-axis'
import { noteIndexOf } from '../sounding'
import { noteRadius, type Theme } from '../tokens'
import { noteRect, type ViewParams } from '../transform'
import { viewParams } from '../viewport'
import { drawBackground } from './draw-background'
import { drawKeyboard } from './draw-keyboard'
import { createSheen, fillNote } from './note-shape'

/** Middle C is white in every layout, so its span is a white key's size. */
const REFERENCE_WHITE_KEY = 60

const noteColor = (colors: Theme['colors'], note: Note): string => {
  const hand = note.hand ?? 'unassigned'
  return isBlackKey(note.pitch) ? colors[`hand.${hand}.black`] : colors[`hand.${hand}`]
}

/** The falling view with the playhead at the keyboard and one fall time on screen. */
const showcaseView = ({ layout, tick, timeline }: ShowcaseFrame): ViewParams =>
  viewParams(
    {
      orientation: 'falling',
      pxPerTick: layout.noteArea.height / timeline.fallTicks,
      scrollTick: tick,
      pitchScrollPx: 0,
    },
    layout,
  )

export const drawShowcaseFrame = (ctx: DrawContext, frame: ShowcaseFrame): void => {
  const { project, layout, theme, tick, timeline } = frame
  const area = layout.noteArea
  const view = showcaseView(frame)
  ctx.save()
  ctx.beginPath()
  ctx.rect(area.x, area.y, area.width, area.height)
  ctx.clip()
  ctx.translate(area.x, area.y)
  drawBackground(ctx, theme.colors, 'falling', area)
  const index = noteIndexOf(project)
  const key = layout.pitch.face(REFERENCE_WHITE_KEY)
  const radius = noteRadius(key.end - key.start)
  const sheen = createSheen(ctx)
  for (const note of index.visible(tick, tick + timeline.fallTicks)) {
    fillNote(ctx, noteRect(view, note), radius, noteColor(theme.colors, note), sheen)
  }
  ctx.restore()

  const lit = new Map(index.soundingAt(tick).map((n) => [n.pitch, noteColor(theme.colors, n)]))
  drawKeyboard(ctx, view, layout, theme.colors, lit)
}

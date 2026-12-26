// A Showcase frame (UI_SPEC §9). It depends only on the project and the position, never
// on earlier frames (D20), so seeking and pausing always show the right picture.
import type { Note } from '../../model/types'
import { planGridLines } from '../grid-lines'
import { isBlackKey } from '../pitch-axis'
import type { DrawContext, ShowcaseFrame } from '../renderer'
import { cardOpacity } from '../showcase-timeline'
import { noteIndexOf } from '../sounding'
import { noteRadius, resolveBackground, type Theme } from '../tokens'
import { noteRect, tickLine, visibleTickRange, type ViewParams } from '../transform'
import { viewParams } from '../viewport'
import { drawBackground } from './draw-background'
import { drawKeyboard } from './draw-keyboard'
import { drawKeyGlow } from './draw-key-glow'
import { drawNoteNames } from './draw-note-names'
import { drawTitleCard } from './draw-title-card'
import { createSheen, drawHandBar, fillNote } from './note-shape'
import { snapLine } from './snap-line'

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

/** C and F: the lanes that start at a B|C or E|F boundary. */
const startsGroup = (pitch: number): boolean => pitch % 12 === 0 || pitch % 12 === 5

/** Lines at every B|C and E|F boundary and every downbeat (D19). */
const drawGuideLines = (
  ctx: DrawContext,
  { project, theme }: ShowcaseFrame,
  view: ViewParams,
  dpr: number,
): void => {
  const { width, height } = view.viewport
  ctx.strokeStyle = theme.colors['grid.beat']
  ctx.beginPath()
  // On the lanes the notes fall in, so no note straddles a line.
  for (let pitch = view.pitch.low + 1; pitch <= view.pitch.high; pitch++) {
    if (!startsGroup(pitch)) continue
    const line = snapLine(view.pitch.span(pitch).start, dpr, width)
    ctx.lineWidth = line.width
    ctx.moveTo(line.at, 0)
    ctx.lineTo(line.at, height)
  }
  // No subdivisions at zero zoom, and only the downbeats of the rest are kept.
  for (const { tick, kind } of planGridLines(
    project.meterChanges,
    visibleTickRange(view),
    'whole',
    0,
  )) {
    if (kind !== 'downbeat') continue
    const line = snapLine(tickLine(view, tick).from.y, dpr, height)
    ctx.lineWidth = line.width
    ctx.moveTo(0, line.at)
    ctx.lineTo(width, line.at)
  }
  ctx.stroke()
}

export const drawShowcaseFrame = (ctx: DrawContext, frame: ShowcaseFrame, dpr = 1): void => {
  const { project, layout, theme, tick, timeline } = frame
  const area = layout.noteArea
  const view = showcaseView(frame)
  ctx.save()
  ctx.beginPath()
  ctx.rect(area.x, area.y, area.width, area.height)
  ctx.clip()
  ctx.translate(area.x, area.y)
  const { background, effect, guideLines, handBars, noteNames } = project.showcase
  drawBackground(ctx, resolveBackground(background), 'falling', area)
  const card = cardOpacity(project, timeline, tick)
  const linesOpacity = 1 - card
  if (guideLines && linesOpacity > 0) {
    ctx.globalAlpha = linesOpacity
    drawGuideLines(ctx, frame, view, dpr)
    ctx.globalAlpha = 1
  }
  const index = noteIndexOf(project)
  const key = layout.pitch.face(REFERENCE_WHITE_KEY)
  const radius = noteRadius(key.end - key.start)
  const sheen = createSheen(ctx)
  for (const note of index.visible(tick, tick + timeline.fallTicks)) {
    const rect = noteRect(view, note)
    fillNote(ctx, rect, radius, noteColor(theme.colors, note), sheen)
    if (handBars && note.hand) drawHandBar(ctx, rect, note.hand, theme.colors)
  }
  if (noteNames) drawNoteNames(ctx, frame, view)
  if (effect === 'keyGlow') drawKeyGlow(ctx, frame, view)
  drawTitleCard(ctx, frame, card)
  ctx.restore()

  const lit = new Map(index.soundingAt(tick).map((n) => [n.pitch, noteColor(theme.colors, n)]))
  drawKeyboard(ctx, view, layout, theme.colors, lit)
}

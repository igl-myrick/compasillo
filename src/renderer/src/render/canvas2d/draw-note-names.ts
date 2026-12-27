// Letter names on Showcase notes (UI_SPEC §9), spelled from the key (D27).
import { spellPitch } from '../../model/keys'
import { inForce } from '../../model/time/changes'
import type { Key } from '../../model/types'
import { splitAccidentals, type TextPart } from '../music-text'
import type { DrawContext, ShowcaseFrame } from '../renderer'
import { noteIndexOf } from '../sounding'
import { FONT_FAMILY } from '../tokens'
import { noteRect, visibleTickRange, type ViewParams } from '../transform'
import { besideHandBar } from './note-shape'
import { drawParts, partsWidth } from './text-parts'

const SIZE_PER_LANE = 0.62
const MAX_SIZE = 28
/** Smaller names can't be read. */
const MIN_SIZE = 7
/** A note must be this many times the text's height to hold its name. */
const MIN_NOTE_PER_SIZE = 1.6
/** From the note's bottom edge up to the baseline, in text sizes. */
const BASELINE_UP = 0.35
/** Accidentals about as tall as the letters. */
const GLYPH_SCALE_PER_PX = 0.043
const SIDE_MARGIN = 1.5

export const noteNameSize = (laneWidth: number): number =>
  Math.min(MAX_SIZE, SIZE_PER_LANE * laneWidth)

// Few enough to keep: 12 names in each of 30 keys.
const names = new Map<string, TextPart[]>()
const nameParts = (pitch: number, key: Key): TextPart[] => {
  const id = `${key.tonic} ${key.mode} ${String(pitch % 12)}`
  let parts = names.get(id)
  if (!parts) {
    parts = splitAccidentals(spellPitch(pitch, key))
    names.set(id, parts)
  }
  return parts
}

/** In note-area coordinates, over the notes. */
export const drawNoteNames = (ctx: DrawContext, frame: ShowcaseFrame, view: ViewParams): void => {
  const { project, theme } = frame
  // Every lane is equally wide, so one size serves the whole frame.
  const lane = view.pitch.span(view.pitch.low)
  const size = noteNameSize(lane.end - lane.start)
  if (size < MIN_SIZE) return
  const glyphScale = size * GLYPH_SCALE_PER_PX
  ctx.font = `700 ${String(size)}px ${FONT_FAMILY}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const widths = new Map<TextPart[], number>()
  const { from, to } = visibleTickRange(view)
  for (const note of noteIndexOf(project).visible(from, to)) {
    const r = noteRect(view, note)
    if (r.height < MIN_NOTE_PER_SIZE * size) continue
    const key = inForce(project.keyChanges, note.startTick)
    if (!key) continue
    const parts = nameParts(note.pitch, key)
    let width = widths.get(parts)
    if (width === undefined) {
      width = partsWidth(ctx, parts, glyphScale)
      widths.set(parts, width)
    }
    const room = project.showcase.handBars && note.hand ? besideHandBar(r, note.hand) : r
    const fit = Math.min(1, (room.width - 2 * SIDE_MARGIN) / width)
    const x = room.x + (room.width - width * fit) / 2
    const baseline = r.y + r.height - BASELINE_UP * size
    ctx.fillStyle = theme.colors[`hand.${note.hand ?? 'unassigned'}.ink`]
    if (fit === 1) {
      drawParts(ctx, parts, x, baseline, glyphScale)
      continue
    }
    ctx.save()
    ctx.translate(x, baseline)
    ctx.scale(fit, fit)
    drawParts(ctx, parts, 0, 0, glyphScale)
    ctx.restore()
  }
}

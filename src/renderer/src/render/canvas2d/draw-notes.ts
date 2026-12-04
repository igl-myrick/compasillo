// Notes and the editor overlay, drawn in note-area coordinates (the caller has
// already clipped and translated to the note area's corner).
import { GRID_TICKS } from '../../model/grid'
import type { Note } from '../../model/types'
import type { EditorOverlay } from '../overlay'
import { isBlackKey } from '../pitch-axis'
import type { DrawContext, FrameInput } from '../renderer'
import { noteRadius } from '../tokens'
import { noteRect, visiblePitchRange, visibleTickRange } from '../transform'

const DASH = [4, 3]
const HOVER_FILL = 'rgba(255,255,255,0.14)'
const BOX_FILL = 'rgba(255,255,255,0.06)'
const OUTLINE_WIDTH = 2
/** Middle C is white in every layout, so its span is a white key's size. */
const REFERENCE_WHITE_KEY = 60

const visibleNotes = (frame: FrameInput): Note[] => {
  const ticks = visibleTickRange(frame.view)
  const pitches = visiblePitchRange(frame.view)
  const visible: Note[] = []
  for (const track of frame.project.tracks) {
    for (const note of track.notes) {
      if (note.startTick + note.durationTicks <= ticks.from || note.startTick >= ticks.to) continue
      if (note.pitch < pitches.low || note.pitch > pitches.high) continue
      visible.push(note)
    }
  }
  // Black keys on top, matching hit-testing.
  return visible.sort((a, b) => Number(isBlackKey(a.pitch)) - Number(isBlackKey(b.pitch)))
}

const drawNote = (
  ctx: DrawContext,
  frame: FrameInput,
  overlay: EditorOverlay,
  note: Note,
  radius: number,
): void => {
  const { colors } = frame.theme
  const r = noteRect(frame.view, note)
  ctx.fillStyle = colors[`hand.${note.hand ?? 'unassigned'}`]
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.width, r.height, radius)
  ctx.fill()
  if (overlay.hoverId === note.id) {
    ctx.fillStyle = HOVER_FILL
    ctx.fill()
  }
  if (overlay.selection.has(note.id)) {
    // Stroked half a line inside the edge so the outline stays within the note.
    const inset = OUTLINE_WIDTH / 2
    ctx.strokeStyle = colors['select.outline']
    ctx.lineWidth = OUTLINE_WIDTH
    ctx.beginPath()
    ctx.roundRect(
      r.x + inset,
      r.y + inset,
      Math.max(0, r.width - OUTLINE_WIDTH),
      Math.max(0, r.height - OUTLINE_WIDTH),
      Math.max(0, radius - inset),
    )
    ctx.stroke()
  }
}

const drawBox = (ctx: DrawContext, box: NonNullable<EditorOverlay['box']>): void => {
  ctx.fillStyle = BOX_FILL
  ctx.fillRect(box.x, box.y, box.width, box.height)
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 1
  ctx.setLineDash(DASH)
  ctx.strokeRect(box.x, box.y, box.width, box.height)
  ctx.setLineDash([])
}

const drawInsertion = (
  ctx: DrawContext,
  frame: FrameInput,
  point: NonNullable<EditorOverlay['insertion']>,
  radius: number,
): void => {
  const { pitch } = frame.view
  if (point.pitch < pitch.low || point.pitch > pitch.high) return
  const cell = noteRect(frame.view, {
    startTick: point.tick,
    durationTicks: GRID_TICKS[frame.grid],
    pitch: point.pitch,
  })
  ctx.strokeStyle = frame.theme.colors.insertion
  ctx.lineWidth = 1
  ctx.setLineDash(DASH)
  ctx.beginPath()
  ctx.roundRect(cell.x, cell.y, cell.width, cell.height, radius)
  ctx.stroke()
  // The cell's near edge in time: its bottom when falling, its left in the roll.
  const area = frame.layout.noteArea
  ctx.globalAlpha = 0.35
  ctx.beginPath()
  if (frame.view.orientation === 'falling') {
    const y = cell.y + cell.height
    ctx.moveTo(0, y)
    ctx.lineTo(area.width, y)
  } else {
    ctx.moveTo(cell.x, 0)
    ctx.lineTo(cell.x, area.height)
  }
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.setLineDash([])
}

export const drawNotes = (ctx: DrawContext, frame: FrameInput): void => {
  const key = frame.layout.pitch.span(REFERENCE_WHITE_KEY)
  const radius = noteRadius(key.end - key.start)
  for (const note of visibleNotes(frame)) drawNote(ctx, frame, frame.overlay, note, radius)
  if (frame.overlay.box) drawBox(ctx, frame.overlay.box)
  if (frame.overlay.insertion) drawInsertion(ctx, frame, frame.overlay.insertion, radius)
}

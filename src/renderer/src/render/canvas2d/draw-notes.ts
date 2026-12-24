// Notes and the editor overlay, drawn in note-area coordinates (the caller has
// already clipped and translated to the note area's corner).
import type { Note } from '../../model/types'
import type { EditorOverlay } from '../overlay'
import { isBlackKey } from '../pitch-axis'
import type { DrawContext, FrameInput } from '../renderer'
import { noteRadius } from '../tokens'
import { noteRect, type Rect, visiblePitchRange, visibleTickRange } from '../transform'

const DASH = [4, 3]
const HOVER_FILL = 'rgba(255,255,255,0.14)'
const BOX_FILL = 'rgba(255,255,255,0.06)'
const OUTLINE_WIDTH = 2
/** Middle C is white in every layout, so its span is a white key's size. */
const REFERENCE_WHITE_KEY = 60
const REFUSED_ALPHA = 0.6
// The bar sits inside the note with a margin of the note's own color around it, so it
// reads as a mark on the note and never as an edge or shadow (mockup: editor-states).
const HAND_BAR_WIDTH = 3
const HAND_BAR_SIDE_INSET = 2
const HAND_BAR_END_INSET = 3
const HAND_BAR_RADIUS = 1.5
const HAND_BAR_ALPHA = 0.85
/** Smaller notes skip the bar: it would cover most of the note. */
const HAND_BAR_MIN_NOTE = 10

const visibleNotes = (frame: FrameInput): Note[] => {
  const ticks = visibleTickRange(frame.view)
  const pitches = visiblePitchRange(frame.view)
  // A dragged note is drawn at its preview position instead.
  const hidden = new Set(frame.overlay.preview?.notes.map((n) => n.id))
  const visible: Note[] = []
  for (const track of frame.project.tracks) {
    for (const note of track.notes) {
      if (note.startTick + note.durationTicks <= ticks.from || note.startTick >= ticks.to) continue
      if (note.pitch < pitches.low || note.pitch > pitches.high) continue
      if (hidden.has(note.id)) continue
      visible.push(note)
    }
  }
  // Black keys on top, matching hit-testing.
  return visible.sort((a, b) => Number(isBlackKey(a.pitch)) - Number(isBlackKey(b.pitch)))
}

type DrawnNote = Pick<Note, 'id' | 'pitch' | 'startTick' | 'durationTicks' | 'hand'>

const allNotes = (frame: FrameInput): Note[] => frame.project.tracks.flatMap((t) => t.notes)

const outline = (
  ctx: DrawContext,
  r: Rect,
  radius: number,
  color: string,
  width = OUTLINE_WIDTH,
  from = 0,
): void => {
  // Stroked half a line inside the edge so the outline stays within the note.
  const inset = from + width / 2
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.roundRect(
    r.x + inset,
    r.y + inset,
    Math.max(0, r.width - 2 * inset),
    Math.max(0, r.height - 2 * inset),
    Math.max(0, radius - inset),
  )
  ctx.stroke()
}

/**
 * Red with a dark line inside it: the red alone would vanish on a note of a similar
 * custom color. On a small note the dark line thins, so the note keeps some color.
 */
const conflictOutline = (ctx: DrawContext, frame: FrameInput, r: Rect, radius: number): void => {
  const { colors } = frame.theme
  outline(ctx, r, radius, colors.danger)
  const inside = Math.min(r.width, r.height) / 2 - OUTLINE_WIDTH
  const gap = Math.min(OUTLINE_WIDTH, inside / 2)
  if (gap > 0) outline(ctx, r, radius, colors['danger.gap'], gap, OUTLINE_WIDTH)
}

const drawNote = (
  ctx: DrawContext,
  frame: FrameInput,
  overlay: EditorOverlay,
  note: DrawnNote,
  radius: number,
): void => {
  const { colors } = frame.theme
  const r = noteRect(frame.view, note)
  const { split } = overlay
  const hand =
    split && overlay.selection.has(note.id)
      ? note.pitch < split.pitch
        ? 'left'
        : 'right'
      : (note.hand ?? 'unassigned')
  ctx.fillStyle = isBlackKey(note.pitch) ? colors[`hand.${hand}.black`] : colors[`hand.${hand}`]
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.width, r.height, radius)
  ctx.fill()
  // Screen-left for the left hand, screen-right for the right, in both views.
  if (
    frame.handBars &&
    hand !== 'unassigned' &&
    r.width >= HAND_BAR_MIN_NOTE &&
    r.height >= HAND_BAR_MIN_NOTE
  ) {
    ctx.fillStyle = colors[`hand.${hand}.ink`]
    ctx.globalAlpha = HAND_BAR_ALPHA
    const x =
      hand === 'left'
        ? r.x + HAND_BAR_SIDE_INSET
        : r.x + r.width - HAND_BAR_SIDE_INSET - HAND_BAR_WIDTH
    ctx.beginPath()
    ctx.roundRect(
      x,
      r.y + HAND_BAR_END_INSET,
      HAND_BAR_WIDTH,
      r.height - 2 * HAND_BAR_END_INSET,
      HAND_BAR_RADIUS,
    )
    ctx.fill()
    ctx.globalAlpha = 1
  }
  if (overlay.hoverId === note.id) {
    ctx.fillStyle = HOVER_FILL
    // The bar may have replaced the path; the brighten covers the whole note.
    ctx.beginPath()
    ctx.roundRect(r.x, r.y, r.width, r.height, radius)
    ctx.fill()
  }
  if (overlay.selection.has(note.id)) outline(ctx, r, radius, colors['select.outline'])
}

const drawPreview = (
  ctx: DrawContext,
  frame: FrameInput,
  preview: NonNullable<EditorOverlay['preview']>,
  radius: number,
): void => {
  const { colors } = frame.theme
  const { low, high } = frame.view.pitch
  for (const note of preview.notes) {
    // The key axis has no lane outside the keyboard; the message says why.
    if (note.pitch < low || note.pitch > high) continue
    if (!preview.refused) {
      drawNote(ctx, frame, frame.overlay, note, radius)
      continue
    }
    const r = noteRect(frame.view, note)
    ctx.fillStyle = colors.danger
    ctx.globalAlpha = REFUSED_ALPHA
    ctx.beginPath()
    ctx.roundRect(r.x, r.y, r.width, r.height, radius)
    ctx.fill()
    ctx.globalAlpha = 1
    conflictOutline(ctx, frame, r, radius)
  }
  if (!preview.refused) return
  const ids = new Set(preview.notes.map((n) => n.id))
  const notes = allNotes(frame)
  for (const note of notes) {
    if (preview.hitIds.has(note.id)) {
      conflictOutline(ctx, frame, noteRect(frame.view, note), radius)
    }
  }
  // Where the dragged notes return to if let go now.
  ctx.strokeStyle = colors.danger
  ctx.lineWidth = 1
  ctx.setLineDash(DASH)
  for (const note of notes) {
    if (!ids.has(note.id)) continue
    const r = noteRect(frame.view, note)
    ctx.beginPath()
    ctx.roundRect(r.x, r.y, r.width, r.height, radius)
    ctx.stroke()
  }
  ctx.setLineDash([])
}

const drawFlash = (
  ctx: DrawContext,
  frame: FrameInput,
  flash: NonNullable<EditorOverlay['flash']>,
  radius: number,
): void => {
  if (performance.now() >= flash.until) return
  for (const note of allNotes(frame)) {
    if (flash.ids.has(note.id)) {
      conflictOutline(ctx, frame, noteRect(frame.view, note), radius)
    }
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
    durationTicks: frame.newNoteTicks,
    pitch: point.pitch,
  })
  ctx.strokeStyle = frame.theme.colors.insertion
  ctx.lineWidth = 1
  ctx.setLineDash(DASH)
  ctx.beginPath()
  ctx.roundRect(cell.x, cell.y, cell.width, cell.height, radius)
  ctx.stroke()
  ctx.setLineDash([])
}

/** A line at the low edge of the split pitch's lane: below it goes to the left hand. */
const drawSplitLine = (ctx: DrawContext, frame: FrameInput, pitch: number): void => {
  const { view } = frame
  if (pitch < view.pitch.low || pitch > view.pitch.high) return
  const lane = noteRect(view, { pitch, startTick: view.scrollTick, durationTicks: 1 })
  const area = frame.layout.noteArea
  ctx.strokeStyle = frame.theme.colors['text.primary']
  ctx.lineWidth = 1
  ctx.beginPath()
  if (view.orientation === 'falling') {
    ctx.moveTo(lane.x, 0)
    ctx.lineTo(lane.x, area.height)
  } else {
    const y = lane.y + lane.height
    ctx.moveTo(0, y)
    ctx.lineTo(area.width, y)
  }
  ctx.stroke()
}

export const drawNotes = (ctx: DrawContext, frame: FrameInput): void => {
  const key = frame.layout.pitch.face(REFERENCE_WHITE_KEY)
  const radius = noteRadius(key.end - key.start)
  for (const note of visibleNotes(frame)) drawNote(ctx, frame, frame.overlay, note, radius)
  const { preview, flash } = frame.overlay
  if (preview) drawPreview(ctx, frame, preview, radius)
  if (flash) drawFlash(ctx, frame, flash, radius)
  if (frame.overlay.box) drawBox(ctx, frame.overlay.box)
  if (frame.overlay.insertion) drawInsertion(ctx, frame, frame.overlay.insertion, radius)
  if (frame.overlay.split) drawSplitLine(ctx, frame, frame.overlay.split.pitch)
}

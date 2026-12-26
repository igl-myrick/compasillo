// Key glow (UI_SPEC §9): a soft bloom rising from each pressed key.
import { secondsToTick, tickToSeconds } from '../../model/time/tempo'
import type { DrawContext, ShowcaseFrame } from '../renderer'
import { GLOW_FADE_S, glowAt, noteIndexOf } from '../sounding'
import type { ViewParams } from '../transform'

/** In white-key widths. */
const HALF_WIDTH = 1.9
const HEIGHT = 3.4
/** Opacity from the key outward, as two hex digits after the hand color. */
const FALLOFF = [
  [0, 'cc'],
  [0.35, '5c'],
  [0.7, '14'],
  [1, '00'],
] as const

/** In note-area coordinates, over the notes and clipped to the area. */
export const drawKeyGlow = (ctx: DrawContext, frame: ShowcaseFrame, view: ViewParams): void => {
  const { project, tick, theme } = frame
  const tempos = project.tempoChanges
  const fadingFrom = secondsToTick(tempos, tickToSeconds(tempos, tick) - GLOW_FADE_S)
  // A key struck again while it fades glows once, at the stronger of the two.
  const keys = new Map<number, { level: number; color: string }>()
  for (const note of noteIndexOf(project).visible(fadingFrom, tick + 1)) {
    const level = glowAt(note, tick, tempos)
    if (level <= (keys.get(note.pitch)?.level ?? 0)) continue
    keys.set(note.pitch, { level, color: theme.colors[`hand.${note.hand ?? 'unassigned'}`] })
  }
  const lane = view.pitch.span(view.pitch.low)
  // A lane is 7/12 of a white key.
  const whiteKey = ((lane.end - lane.start) * 12) / 7
  for (const [pitch, { level, color }] of keys) {
    const { start, end } = view.pitch.span(pitch)
    ctx.save()
    // One unit wide and high, stretched into an ellipse around the key's top edge.
    ctx.translate((start + end) / 2, view.viewport.height)
    ctx.scale(HALF_WIDTH * whiteKey, HEIGHT * whiteKey)
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    for (const [stop, alpha] of FALLOFF) gradient.addColorStop(stop, color + alpha)
    ctx.globalAlpha = level
    ctx.fillStyle = gradient
    ctx.fillRect(-1, -1, 2, 1)
    ctx.restore()
  }
}

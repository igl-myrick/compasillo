// When things happen in Showcase, in ticks (D19): the title card, the one-screen
// lead-in, the music and the empty ending. Time before the piece is negative ticks at
// the opening tempo, so a frame depends only on the project and the position (D20).
import { PPQ } from '@shared/constants'
import { lastNoteEnd } from '../model/last-note-end'
import { secondsToTick, tickToSeconds } from '../model/time/tempo'
import type { Project } from '../model/types'

export const CARD_HOLD_S = 3
export const CARD_FADE_S = 0.6
export const ENDING_HOLD_S = 2

export type ShowcaseTimeline = {
  /** Ticks visible between the top edge and the keyboard. */
  fallTicks: number
  /** Where the title card appears; equal to leadInTick when it's off. */
  startTick: number
  leadInTick: number
  endTick: number
}

const openingTicksPerSecond = (project: Project): number =>
  ((project.tempoChanges[0]?.bpm ?? 120) * PPQ) / 60

const firstNoteStart = (project: Project): number | null => {
  let first: number | null = null
  for (const track of project.tracks) {
    for (const n of track.notes) if (first === null || n.startTick < first) first = n.startTick
  }
  return first
}

export const showcaseTimeline = (project: Project): ShowcaseTimeline => {
  const perSecond = openingTicksPerSecond(project)
  const { fallSeconds, titleCard } = project.showcase
  const fallTicks = fallSeconds * perSecond
  const first = firstNoteStart(project)
  const leadInTick = first === null ? 0 : Math.min(0, first - fallTicks)
  const tempos = project.tempoChanges
  return {
    fallTicks,
    leadInTick,
    startTick: titleCard ? leadInTick - (CARD_HOLD_S + CARD_FADE_S) * perSecond : leadInTick,
    endTick: secondsToTick(tempos, tickToSeconds(tempos, lastNoteEnd(project)) + ENDING_HOLD_S),
  }
}

/** 1 while the card holds, falling to 0 over the fade; 0 when it's off. */
export const cardOpacity = (project: Project, t: ShowcaseTimeline, tick: number): number => {
  if (!project.showcase.titleCard || tick >= t.leadInTick) return 0
  const elapsed = (tick - t.startTick) / openingTicksPerSecond(project)
  return Math.min(1, Math.max(0, 1 - (elapsed - CARD_HOLD_S) / CARD_FADE_S))
}

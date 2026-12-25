import { positionAt } from '../../model/time/meter'
import type { MeterChange } from '../../model/types'

const SIXTEENTH_TICKS = 120

/** Measure, beat and sixteenth within the beat, all from 1: "12 · 3 · 1". */
export const positionParts = (meters: readonly MeterChange[], tick: number): string => {
  const { measure, beat, tickInBeat } = positionAt(meters, Math.max(0, tick))
  return [measure, beat, Math.floor(tickInBeat / SIXTEENTH_TICKS) + 1].join(' · ')
}

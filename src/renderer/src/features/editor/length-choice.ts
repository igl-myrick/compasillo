// Note-length keys: which new-note length a length command picks (UI_SPEC §6.3).
import { GRID_IDS } from '@shared/constants'
import type { CommandId } from '@shared/shortcuts'
import { GRID_TICKS, type GridId } from '../../model/grid'
import { baseOf, isTriplet, withTriplet, type Base } from './grid-choice'

const BASE_FOR_COMMAND: Partial<Record<CommandId, Base>> = {
  'length.64th': '64th',
  'length.32nd': '32nd',
  'length.16th': '16th',
  'length.eighth': 'eighth',
  'length.quarter': 'quarter',
  'length.half': 'half',
  'length.whole': 'whole',
}

/** The grid value a length equals, or null for a length such as a dotted quarter. */
export const lengthGrid = (ticks: number): GridId | null =>
  GRID_IDS.find((grid) => GRID_TICKS[grid] === ticks) ?? null

/**
 * A digit sets the base value and keeps triplet on if the length was a triplet; Triplet
 * toggles it, and leaves a whole note or a length that is no grid value alone.
 */
export const lengthForCommand = (id: CommandId, ticks: number): number => {
  const current = lengthGrid(ticks)
  if (id === 'length.triplet') {
    return current ? GRID_TICKS[withTriplet(baseOf(current), !isTriplet(current))] : ticks
  }
  const base = BASE_FOR_COMMAND[id]
  if (!base) return ticks
  return GRID_TICKS[withTriplet(base, current !== null && isTriplet(current))]
}

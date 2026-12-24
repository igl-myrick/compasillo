// Grid values (D7). Every value is a whole number of ticks at 480 PPQ. The grid is
// app-wide UI state, never saved in the project.
import type { GRID_IDS } from '@shared/constants'

export type GridId = (typeof GRID_IDS)[number]

export const GRID_TICKS: Record<GridId, number> = {
  whole: 1920,
  half: 960,
  'half-triplet': 640,
  quarter: 480,
  'quarter-triplet': 320,
  eighth: 240,
  'eighth-triplet': 160,
  '16th': 120,
  '16th-triplet': 80,
  '32nd': 60,
  '32nd-triplet': 40,
  '64th': 30,
  '64th-triplet': 20,
}

/** `'none'` means snap is off: the grid is still drawn, but ticks are exact. */
export type GridSetting = GridId | 'none'

export const DEFAULT_GRID: GridId = 'eighth'

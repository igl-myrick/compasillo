// Grid values (D7). Every value is a whole number of ticks at 480 PPQ. The grid is
// app-wide UI state, never saved in the project.

export type GridId =
  | 'whole'
  | 'half'
  | 'half-triplet'
  | 'quarter'
  | 'quarter-triplet'
  | 'eighth'
  | 'eighth-triplet'
  | '16th'
  | '16th-triplet'
  | '32nd'
  | '32nd-triplet'
  | '64th'
  | '64th-triplet'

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

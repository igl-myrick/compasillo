// Grid selector logic: which grid a command picks, and how a grid is named and drawn.
import type { CommandId } from '@shared/shortcuts'
import type { GridId } from '../../model/grid'
import type { GlyphName } from '../../render/glyphs'

export type Base = 'whole' | 'half' | 'quarter' | 'eighth' | '16th' | '32nd' | '64th'

const BASE_FOR_COMMAND: Partial<Record<CommandId, Base>> = {
  'grid.64th': '64th',
  'grid.32nd': '32nd',
  'grid.16th': '16th',
  'grid.eighth': 'eighth',
  'grid.quarter': 'quarter',
  'grid.half': 'half',
  'grid.whole': 'whole',
}

const NAMES: Record<Base, string> = {
  whole: 'Whole',
  half: 'Half',
  quarter: 'Quarter',
  eighth: 'Eighth',
  '16th': 'Sixteenth',
  '32nd': '32nd',
  '64th': '64th',
}

// There is no 32nd or 64th glyph, so both use the sixteenth's.
const GLYPHS: Record<Base, GlyphName> = {
  whole: 'whole',
  half: 'half',
  quarter: 'quarter',
  eighth: 'eighth',
  '16th': 'sixteenth',
  '32nd': 'sixteenth',
  '64th': 'sixteenth',
}

/** Coarse to fine: the order of the selector. */
export const GRID_ORDER: readonly GridId[] = [
  'whole',
  'half',
  'half-triplet',
  'quarter',
  'quarter-triplet',
  'eighth',
  'eighth-triplet',
  '16th',
  '16th-triplet',
  '32nd',
  '32nd-triplet',
  '64th',
  '64th-triplet',
]

export const baseOf = (grid: GridId): Base =>
  (grid.endsWith('-triplet') ? grid.slice(0, -'-triplet'.length) : grid) as Base

export const isTriplet = (grid: GridId): boolean => grid.endsWith('-triplet')

export const withTriplet = (base: Base, triplet: boolean): GridId =>
  // A whole note has no triplet value.
  triplet && base !== 'whole' ? `${base}-triplet` : base

/**
 * The grid a grid command picks. A digit sets the base value and keeps triplet on if the
 * new value has one; Triplet toggles it (and does nothing on whole, where the command
 * is disabled).
 */
export const gridForCommand = (id: CommandId, current: GridId): GridId => {
  if (id === 'grid.triplet') return withTriplet(baseOf(current), !isTriplet(current))
  const base = BASE_FOR_COMMAND[id]
  return base ? withTriplet(base, isTriplet(current)) : current
}

export const gridLabel = (grid: GridId): { glyph: GlyphName; triplet: boolean; name: string } => {
  const base = baseOf(grid)
  const triplet = isTriplet(grid)
  return { glyph: GLYPHS[base], triplet, name: triplet ? `${NAMES[base]} triplet` : NAMES[base] }
}

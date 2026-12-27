import type { ImportReport } from '../import-midi'

/** A report of a file that needed no changes, except the ones given. */
export const importReport = (changes: Partial<ImportReport> = {}): ImportReport => ({
  notes: 12,
  lowestPitch: 48,
  highestPitch: 72,
  overlapsTrimmed: 0,
  pedalExtended: 0,
  rescaled: null,
  clampedTempos: [],
  convertedMeters: [],
  movedChanges: 0,
  drumNotes: 0,
  pastCap: 0,
  handSource: 'names',
  ...changes,
})

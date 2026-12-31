// What a MIDI import changed, in words (UI_SPEC §11).
import type { ImportReport } from '../../midi/import-midi'

/** `details` has the warnings first. */
export type ImportSummary = { line: string; details: string[] }

const number = (n: number): string => n.toLocaleString('en-US')

const count = (n: number, one: string): string => `${number(n)} ${one}${n === 1 ? '' : 's'}`

const were = (n: number): string => (n === 1 ? 'was' : 'were')

/** Rescaling only ever halves or doubles, so the factor is a power of two. */
const rescaleWords = (factor: number): string => {
  if (factor === 0.5) return 'halved'
  if (factor === 2) return 'doubled'
  return factor < 1 ? `divided by ${1 / factor}` : `multiplied by ${factor}`
}

/**
 * Warnings are for music that was lost or may sound different. Everything else is
 * listed without one, or nearly every piano recording would come with a warning.
 * `keyRange` is the soundfont's, or null while it's still loading.
 */
export const importSummary = (
  report: ImportReport,
  keyRange: { low: number; high: number } | null,
): ImportSummary => {
  const warnings: string[] = []
  const notes: string[] = []
  const { overlapsTrimmed, movedChanges, drumNotes, pastCap, rescaled } = report

  if (overlapsTrimmed > 0) {
    warnings.push(
      `${count(overlapsTrimmed, 'note')} overlapped another note of the same pitch and ${were(overlapsTrimmed)} trimmed or removed.`,
    )
  }
  for (const { measure, from, to } of report.clampedTempos) {
    warnings.push(
      `Measure ${number(measure)}: tempo ${number(from)} BPM changed to ${number(to)} BPM.`,
    )
  }
  for (const { measure, from, to } of report.convertedMeters) {
    const meter = `Measure ${number(measure)}: meter ${from}`
    if (to === null) warnings.push(`${meter} isn't supported and was left out.`)
    else notes.push(`${meter} converted to ${to}.`)
  }
  if (movedChanges > 0) {
    warnings.push(
      `${count(movedChanges, 'meter or key change')} ${were(movedChanges)} moved to the next measure start.`,
    )
  }
  if (drumNotes > 0) {
    warnings.push(`${count(drumNotes, 'drum note')} ${were(drumNotes)} left out.`)
  }
  if (pastCap > 0) {
    warnings.push(
      `${count(pastCap, 'note')} past the length limit ${were(pastCap)} cut short or left out.`,
    )
  }
  if (keyRange && (report.lowestPitch < keyRange.low || report.highestPitch > keyRange.high)) {
    warnings.push("Some notes are outside the soundfont's range and may be silent.")
  }

  if (rescaled) {
    notes.unshift(
      `Tempo changed from ${number(rescaled.from)} to ${number(rescaled.to)}, with note lengths ${rescaleWords(rescaled.factor)} to match.`,
    )
  }
  if (report.pedalExtended > 0) notes.unshift('The pedal was folded into note lengths.')
  if (report.handSource === 'split') notes.push('Hands were split at middle C.')
  if (report.handSource === 'two-parts') notes.push('The higher part was set as the right hand.')

  const line = `Imported ${count(report.notes, 'note')}${warnings.length > 0 ? ' with warnings' : ''}`
  return { line, details: [...warnings, ...notes] }
}

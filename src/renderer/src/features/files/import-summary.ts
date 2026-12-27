// What a MIDI import changed, in words (UI_SPEC §11).
import { LIMITS } from '@shared/constants'
import type { ImportReport } from '../../midi/import-midi'

export type ImportSummary = { line: string; details: string[] }

const number = (n: number): string => n.toLocaleString('en-US')

const count = (n: number, one: string, many = `${one}s`): string =>
  `${number(n)} ${n === 1 ? one : many}`

/** Rescaling only ever halves or doubles, so the factor is a power of two. */
const rescaleWords = (factor: number): { lengths: string; notes: string } => {
  if (factor === 0.5) return { lengths: 'halved', notes: 'half as long' }
  if (factor === 2) return { lengths: 'doubled', notes: 'twice as long' }
  return factor < 1
    ? { lengths: `divided by ${1 / factor}`, notes: `${1 / factor} times shorter` }
    : { lengths: `multiplied by ${factor}`, notes: `${factor} times longer` }
}

/** `keyRange` is the soundfont's, or null while it's still loading. */
export const importSummary = (
  report: ImportReport,
  keyRange: { low: number; high: number } | null,
): ImportSummary => {
  const parts = [`Imported ${count(report.notes, 'note')}`]
  const details: string[] = []

  const { overlapsTrimmed, pedalExtended, rescaled, clampedTempos, convertedMeters } = report
  if (overlapsTrimmed > 0) {
    const were = overlapsTrimmed === 1 ? 'was' : 'were'
    parts.push(`${count(overlapsTrimmed, 'overlap')} trimmed`)
    details.push(
      `${count(overlapsTrimmed, 'note')} overlapped another note of the same pitch and ${were} trimmed or removed.`,
    )
  }
  if (pedalExtended > 0) {
    const were = pedalExtended === 1 ? 'was' : 'were'
    parts.push('pedal folded into note lengths')
    details.push(
      `Pedal: ${count(pedalExtended, 'note')} ${were} lengthened to the pedal's release.`,
    )
  }
  if (rescaled) {
    const { lengths, notes } = rescaleWords(rescaled.factor)
    parts.push(`note lengths ${lengths} to fit the tempo limit`)
    details.push(
      `Tempo ${number(rescaled.from)} BPM became ${number(rescaled.to)} BPM, with notes ${notes}. It sounds the same.`,
    )
  }
  if (clampedTempos.length > 0) {
    const [min, max] = LIMITS.bpm
    parts.push(`${count(clampedTempos.length, 'tempo')} limited to ${min}–${max} BPM`)
    for (const { measure, from, to } of clampedTempos) {
      details.push(
        `Measure ${number(measure)}: tempo ${number(from)} BPM changed to ${number(to)} BPM.`,
      )
    }
  }

  const converted = convertedMeters.filter((m) => m.to !== null)
  const skipped = convertedMeters.length - converted.length
  const [only] = converted
  if (only?.to && converted.length === 1) parts.push(`${only.from} converted to ${only.to}`)
  else if (converted.length > 1) parts.push(`${count(converted.length, 'meter')} converted`)
  if (skipped > 0) parts.push(`${count(skipped, 'meter')} left out`)
  for (const { measure, from, to } of convertedMeters) {
    const what = to === null ? "isn't supported and was left out" : `converted to ${to}`
    details.push(`Measure ${number(measure)}: meter ${from} ${what}.`)
  }

  if (report.movedChanges > 0) {
    const were = report.movedChanges === 1 ? 'was' : 'were'
    details.push(
      `${count(report.movedChanges, 'meter or key change')} ${were} moved to the next measure start.`,
    )
  }
  if (report.drumNotes > 0) {
    const were = report.drumNotes === 1 ? 'was' : 'were'
    parts.push('drums left out')
    details.push(`${count(report.drumNotes, 'drum note')} ${were} left out.`)
  }
  if (report.pastCap > 0) {
    const were = report.pastCap === 1 ? 'was' : 'were'
    parts.push(`${count(report.pastCap, 'note')} past the length limit`)
    details.push(
      `${count(report.pastCap, 'note')} ${were} past the longest length an arrangement can have, and ${were} cut short or left out.`,
    )
  }

  if (report.handSource === 'split') parts.push('hands split at middle C')
  if (report.handSource === 'two-parts') {
    details.push('Hands were set by pitch: the higher part is the right hand.')
  }
  if (keyRange && (report.lowestPitch < keyRange.low || report.highestPitch > keyRange.high)) {
    parts.push('some notes may be silent')
    details.push("Some notes are outside the soundfont's range and may be silent.")
  }
  return { line: parts.join(' · '), details }
}

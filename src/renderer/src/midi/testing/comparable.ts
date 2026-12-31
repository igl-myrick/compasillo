import { microsPerQuarter } from '../../model/time/tempo'
import type { Project } from '../../model/types'
import type { ImportReport } from '../import-midi'

/** What a MIDI round trip must keep (ARCHITECTURE_SPEC §6), in an order of its own. */
export const comparable = (project: Project) => ({
  tempos: project.tempoChanges.map(({ tick, bpm }) => [tick, microsPerQuarter(bpm)]),
  meters: project.meterChanges.map((m) => [m.tick, m.numerator, m.denominator]),
  keys: project.keyChanges.map((k) => [k.tick, k.tonic, k.mode]),
  notes: project.tracks
    .flatMap((track, i) =>
      track.notes.map((n) =>
        [i, n.startTick, n.pitch, n.durationTicks, n.velocity, n.hand ?? 'none'].join(' '),
      ),
    )
    .sort(),
})

/** The report of a file that needed no changes. */
export const unchanged: Partial<ImportReport> = {
  overlapsTrimmed: 0,
  pedalExtended: 0,
  rescaled: null,
  clampedTempos: [],
  convertedMeters: [],
  movedChanges: 0,
  drumNotes: 0,
  pastCap: 0,
}

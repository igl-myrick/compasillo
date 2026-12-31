// A MIDI file as a new project, with a report of what had to change (§6).
import { LAYOUT_RANGES, MAX_TICK, PPQ } from '@shared/constants'
import { createProject } from '../model/factory'
import type { IdGenerator } from '../model/ids'
import { overlapTrims } from '../model/overlap'
import { positionAt } from '../model/time/meter'
import type { Layout, Note, Project } from '../model/types'
import { assignHands, type HandSource } from './assign-hands'
import { foldPedal } from './fold-pedal'
import {
  importKeys,
  importMeters,
  importTempos,
  tempoRescale,
  type MeterConversion,
  type TempoClamp,
  type TempoRescale,
} from './import-changes'
import { readSong, type ReadError, type SongNote } from './read-song'

export type ImportReport = {
  notes: number
  lowestPitch: number
  highestPitch: number
  /** Overlaps in the file itself, not repeats under the pedal. */
  overlapsTrimmed: number
  pedalExtended: number
  rescaled: TempoRescale | null
  clampedTempos: (TempoClamp & { measure: number })[]
  convertedMeters: (MeterConversion & { measure: number })[]
  /** Meter and key changes moved to the next measure start. */
  movedChanges: number
  drumNotes: number
  /** Notes dropped or cut short by the length cap. */
  pastCap: number
  handSource: HandSource
}

export type ImportResult =
  { ok: true; project: Project; report: ImportReport } | { ok: false; error: ReadError }

type TimedNote = Pick<SongNote, 'part' | 'pitch' | 'velocity'> &
  Pick<Note, 'startTick' | 'durationTicks'>

const smallestLayout = (low: number, high: number): Layout => {
  const fits = ([61, 88] as const).find(
    (layout) => low >= LAYOUT_RANGES[layout].low && high <= LAYOUT_RANGES[layout].high,
  )
  return fits ?? 128
}

export const importMidi = (bytes: Uint8Array, title: string, newId: IdGenerator): ImportResult => {
  const read = readSong(bytes)
  if (!read.ok) return read
  const { song } = read

  const folded = foldPedal(song)
  const rescaled = tempoRescale(song.tempos, song.lastTick)
  const factor = rescaled?.factor ?? 1
  // One step, so nothing is rounded twice.
  const toTick = (tick: number): number => Math.round((tick * PPQ * factor) / song.ppq)
  const retimed = <T extends { tick: number }>(change: T): T => ({
    ...change,
    tick: toTick(change.tick),
  })

  let pastCap = 0
  const timed: TimedNote[] = []
  for (const { part, pitch, velocity, startTick, endTick } of folded.notes) {
    const start = toTick(startTick)
    const end = Math.max(start + 1, toTick(endTick))
    if (end > MAX_TICK) pastCap++
    if (start >= MAX_TICK) continue
    const durationTicks = Math.min(end, MAX_TICK) - start
    timed.push({ part, pitch, velocity, startTick: start, durationTicks })
  }

  const trims = overlapTrims(timed)
  const kept = timed.flatMap((note, i) => {
    const durationTicks = trims.get(i)
    if (durationTicks === undefined) return [note]
    return durationTicks === null ? [] : [{ ...note, durationTicks }]
  })
  if (kept.length === 0) return { ok: false, error: 'no-notes' }

  let lowestPitch = 127
  let highestPitch = 0
  for (const { pitch } of kept) {
    lowestPitch = Math.min(lowestPitch, pitch)
    highestPitch = Math.max(highestPitch, pitch)
  }

  const tempos = importTempos(song.tempos.map((t) => ({ ...retimed(t), bpm: t.bpm * factor })))
  const meters = importMeters(song.meters.map(retimed), factor)
  const keys = importKeys(song.keys.map(retimed), meters.changes)
  const inMeasure = <T extends { tick: number }>(change: T): T & { measure: number } => ({
    ...change,
    measure: positionAt(meters.changes, change.tick).measure,
  })

  const { hands, source } = assignHands({ format: song.format, parts: song.parts, notes: kept })
  const project = createProject({ title, layout: smallestLayout(lowestPitch, highestPitch) }, newId)
  return {
    ok: true,
    project: {
      ...project,
      tempoChanges: tempos.changes,
      meterChanges: meters.changes,
      keyChanges: keys.changes,
      tracks: project.tracks.map((track) => ({
        ...track,
        notes: kept.map(({ pitch, startTick, durationTicks, velocity }, i) => ({
          id: newId(),
          pitch,
          startTick,
          durationTicks,
          velocity,
          hand: hands[i] ?? null,
        })),
      })),
    },
    report: {
      notes: kept.length,
      lowestPitch,
      highestPitch,
      overlapsTrimmed: trims.size,
      pedalExtended: folded.extended,
      rescaled,
      clampedTempos: tempos.clamped.map(inMeasure),
      convertedMeters: meters.converted.map(inMeasure),
      movedChanges: meters.moved + keys.moved,
      drumNotes: song.drumNotes,
      pastCap,
      handSource: source,
    },
  }
}

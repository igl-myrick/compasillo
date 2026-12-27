import { describe, expect, it } from 'vitest'
import { MAX_TICK } from '@shared/constants'
import { projectSchemaV1 } from '@shared/project-schema'
import { sequentialIds } from '../model/ids'
import { repairOverlaps } from '../model/overlap'
import { isMeasureStart, positionAt } from '../model/time/meter'
import { tickToSeconds } from '../model/time/tempo'
import type { Note, Project } from '../model/types'
import { checkInvariants } from '../model/validate'
import { importMidi, type ImportReport } from './import-midi'
import {
  buildMidi,
  key,
  meter,
  name,
  note,
  pedal,
  tempo,
  type TestEvent,
} from './testing/build-midi'

/** Imports a file, and checks what every import must satisfy. */
const importTracks = (
  tracks: TestEvent[][],
  ppq = 480,
): { project: Project; notes: Note[]; report: ImportReport } => {
  const result = importMidi(buildMidi({ tracks, ppq }), 'Song', sequentialIds('n'))
  if (!result.ok) throw new Error(result.error)
  const { project, report } = result
  expect(projectSchemaV1.safeParse(project).error).toBeUndefined()
  expect(checkInvariants(project)).toEqual([])
  expect(repairOverlaps(project).repairs).toEqual([])
  return { project, notes: project.tracks[0]?.notes ?? [], report }
}

const quarters = (count: number): TestEvent[] =>
  Array.from({ length: count }, (_, i) => note(60 + (i % 5), i * 480, (i + 1) * 480)).flat()

describe('rescaling a main tempo out of range', () => {
  it('halves everything at 480 BPM, and it sounds the same', () => {
    const { project, notes, report } = importTracks([
      [tempo(0, 480), meter(0, 4, 4), ...quarters(12)],
    ])
    expect(project.tempoChanges).toEqual([{ tick: 0, bpm: 240 }])
    expect(project.meterChanges).toEqual([{ tick: 0, numerator: 4, denominator: 8 }])
    expect(report.rescaled).toEqual({ from: 480, to: 240, factor: 0.5 })
    expect(report.convertedMeters).toEqual([{ tick: 0, from: '4/4', to: '4/8', measure: 1 }])
    notes.forEach((n, i) => {
      expect(n.durationTicks).toBe(240)
      expect(positionAt(project.meterChanges, n.startTick).measure).toBe(Math.floor(i / 4) + 1)
      expect(tickToSeconds(project.tempoChanges, n.startTick)).toBeCloseTo((i * 60) / 480, 6)
    })
  })

  it('doubles everything at 8 BPM', () => {
    const { project, notes } = importTracks([[tempo(0, 8), meter(0, 4, 4), ...quarters(4)]])
    expect(project.tempoChanges).toEqual([{ tick: 0, bpm: 16 }])
    expect(project.meterChanges).toEqual([{ tick: 0, numerator: 4, denominator: 2 }])
    expect(notes.map((n) => n.durationTicks)).toEqual([960, 960, 960, 960])
  })

  it('merges measures of 3/16, and keeps keys on measure starts', () => {
    const { project } = importTracks([
      [tempo(0, 480), meter(0, 3, 16), key(360, 2), ...quarters(8)],
    ])
    expect(project.meterChanges).toEqual([{ tick: 0, numerator: 3, denominator: 16 }])
    const change = project.keyChanges[1]
    expect(change).toMatchObject({ tonic: 'D' })
    expect(isMeasureStart(project.meterChanges, change?.tick ?? -1)).toBe(true)
  })
})

describe('importMidi', () => {
  it('rescales ticks from other resolutions', () => {
    const { notes } = importTracks([note(60, 96, 144)], 96)
    expect(notes[0]).toMatchObject({ startTick: 480, durationTicks: 240 })
  })

  it('rounds to whole ticks, never to nothing', () => {
    const { notes } = importTracks([[...note(60, 1, 2), ...note(62, 1024, 1024)]], 1024)
    expect(notes.map((n) => [n.startTick, n.durationTicks])).toEqual([
      [0, 1],
      [480, 1],
    ])
  })

  it.each([
    [[36, 96], 61],
    [[35, 60], 88],
    [[20, 60], 128],
  ])('pitches %j need the %i-key layout', (pitches, layout) => {
    const { project, report } = importTracks([pitches.flatMap((p) => note(p, 0, 480))])
    expect(project.layout).toBe(layout)
    expect([report.lowestPitch, report.highestPitch]).toEqual(pitches)
  })

  it('cuts notes at the length cap, and drops ones past it', () => {
    const { notes, report } = importTracks([
      [
        ...note(60, 0, 480),
        ...note(62, MAX_TICK - 100, MAX_TICK),
        ...note(64, MAX_TICK - 50, MAX_TICK + 100),
        ...note(65, MAX_TICK, MAX_TICK + 100),
      ],
    ])
    expect(notes.map((n) => [n.pitch, n.startTick + n.durationTicks])).toEqual([
      [60, 480],
      [62, MAX_TICK],
      [64, MAX_TICK],
    ])
    expect(report.pastCap).toBe(2)
    expect(report.notes).toBe(3)
  })

  it('counts overlaps in the file, but not repeats under the pedal', () => {
    const overlapping = importTracks([[...note(60, 0, 480), ...note(60, 240, 720)]])
    expect(overlapping.notes[0]?.durationTicks).toBe(240)
    expect(overlapping.report).toMatchObject({ overlapsTrimmed: 1, pedalExtended: 0 })

    const pedaled = importTracks([
      [pedal(0, 127), ...note(60, 0, 240), ...note(60, 480, 600), pedal(960, 0)],
    ])
    expect(pedaled.notes.map((n) => n.durationTicks)).toEqual([480, 480])
    expect(pedaled.report).toMatchObject({ overlapsTrimmed: 0, pedalExtended: 2 })
  })

  it('merges parts into one track with hands, and counts drums', () => {
    const { project, notes, report } = importTracks([
      [name('Right Hand'), ...note(72, 0, 480)],
      [name('Left Hand'), ...note(48, 0, 480)],
      [name('Drums'), ...note(36, 0, 480, { channel: 9 })],
    ])
    expect(project.tracks).toHaveLength(1)
    expect(notes.map((n) => n.hand)).toEqual(['right', 'left'])
    expect(report).toMatchObject({ handSource: 'names', drumNotes: 1, notes: 2 })
  })

  it('keeps each note’s hand when an earlier note is dropped', () => {
    const { notes } = importTracks([
      [name('Right Hand'), ...note(72, 0, 240), ...note(72, 0, 480)],
      [name('Left Hand'), ...note(48, 0, 480)],
    ])
    expect(notes.map((n) => [n.pitch, n.hand])).toEqual([
      [72, 'right'],
      [48, 'left'],
    ])
  })

  it('splits by pitch when a second part only doubles the first', () => {
    const { notes, report } = importTracks([
      [...note(72, 0, 480), ...note(48, 0, 480)],
      [...note(72, 0, 480), ...note(48, 0, 480)],
    ])
    expect(notes.map((n) => n.hand)).toEqual(['right', 'left'])
    expect(report).toMatchObject({ handSource: 'split', overlapsTrimmed: 2 })
  })

  it('gives the measure of each tempo it limits', () => {
    const { report } = importTracks([[tempo(1920 * 4, 480), tempo(1920 * 5, 120), ...quarters(40)]])
    expect(report.clampedTempos).toEqual([{ tick: 7680, from: 480, to: 400, measure: 5 }])
  })

  it('counts moved meters and keys together', () => {
    const { report } = importTracks([[meter(1000, 3, 4), key(2500, 1), ...quarters(12)]])
    expect(report.movedChanges).toBe(2)
  })

  it('names a blank title "Untitled"', () => {
    const result = importMidi(buildMidi({ tracks: [note(60, 0, 480)] }), ' ', sequentialIds('n'))
    expect(result).toMatchObject({ ok: true, project: { title: 'Untitled' } })
  })

  it('passes on why a file can’t be read', () => {
    expect(importMidi(new Uint8Array(), 'x', sequentialIds('n'))).toEqual({
      ok: false,
      error: 'unreadable',
    })
  })
})

import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { exportMidi } from '../../src/renderer/src/midi/export-midi'
import { importMidi, type ImportReport } from '../../src/renderer/src/midi/import-midi'
import { comparable, unchanged } from '../../src/renderer/src/midi/testing/comparable'
import { sequentialIds } from '../../src/renderer/src/model/ids'
import { repairOverlaps } from '../../src/renderer/src/model/overlap'
import { checkInvariants } from '../../src/renderer/src/model/validate'

const folder = resolve(import.meta.dirname, '../fixtures/midi')

const plain: Omit<ImportReport, 'notes' | 'lowestPitch' | 'highestPitch'> = {
  overlapsTrimmed: 0,
  pedalExtended: 0,
  rescaled: null,
  clampedTempos: [],
  convertedMeters: [],
  movedChanges: 0,
  drumNotes: 0,
  pastCap: 0,
  handSource: 'split',
}

/** [notes, lowest, highest, right-hand notes, left-hand notes, what differs from a plain file] */
const expected: Record<string, [number, number, number, number, number, Partial<ImportReport>]> = {
  'drums-and-strings.mid': [8, 36, 72, 4, 4, { drumNotes: 4 }],
  'fast-main-tempo.mid': [
    ...([16, 72, 79, 16, 0] as const),
    {
      rescaled: { from: 480, to: 240, factor: 0.5 },
      convertedMeters: [{ tick: 0, from: '4/4', to: '4/8', measure: 1 }],
    },
  ],
  'format-0-two-channels.mid': [12, 48, 79, 8, 4, { handSource: 'two-parts' }],
  'fur_Elise_WoO59.mid': [905, 33, 100, 517, 388, { handSource: 'two-parts' }],
  'named-hands.mid': [13, 48, 79, 8, 4, { handSource: 'names' }],
  'odd-meters.mid': [
    ...([5, 60, 67, 5, 0] as const),
    {
      convertedMeters: [
        { tick: 0, from: '5/1', to: '10/2', measure: 1 },
        { tick: 9600, from: '3/32', to: '3/16', measure: 2 },
        { tick: 17880, from: '255/8', to: null, measure: 4 },
      ],
      movedChanges: 2,
    },
  ],
  'overlaps.mid': [4, 60, 67, 4, 0, { overlapsTrimmed: 2 }],
  'past-cap.mid': [2, 60, 62, 2, 0, { pastCap: 2 }],
  'pedal.mid': [4, 60, 65, 4, 0, { pedalExtended: 4 }],
  'ppq-96.mid': [11, 60, 79, 11, 0, {}],
  'tempo-limits.mid': [
    ...([32, 72, 79, 32, 0] as const),
    { clampedTempos: [{ tick: 7680, from: 480, to: 400, measure: 5 }] },
  ],
}

describe('MIDI fixtures', () => {
  const files = readdirSync(folder).filter((f) => f.endsWith('.mid'))

  it('are all listed here', () => {
    expect(files.sort()).toEqual(Object.keys(expected).sort())
  })

  it.each(Object.entries(expected))(
    '%s imports as expected',
    (file, [n, low, high, r, l, diff]) => {
      const result = importMidi(readFileSync(resolve(folder, file)), file, sequentialIds('n'))
      if (!result.ok) throw new Error(result.error)
      const { project, report } = result
      expect(report).toEqual({
        ...plain,
        notes: n,
        lowestPitch: low,
        highestPitch: high,
        ...diff,
      })
      const hands = project.tracks.flatMap((t) => t.notes.map((note) => note.hand))
      expect(hands.filter((h) => h === 'right')).toHaveLength(r)
      expect(hands.filter((h) => h === 'left')).toHaveLength(l)
      expect(checkInvariants(project)).toEqual([])
      expect(repairOverlaps(project).repairs).toEqual([])
    },
  )

  it.each(files)('%s comes back the same after an export', (file) => {
    const first = importMidi(readFileSync(resolve(folder, file)), file, sequentialIds('n'))
    if (!first.ok) throw new Error(first.error)
    const second = importMidi(exportMidi(first.project), file, sequentialIds('m'))
    if (!second.ok) throw new Error(second.error)
    expect(comparable(second.project)).toEqual(comparable(first.project))
    expect(second.report).toMatchObject({ ...unchanged, handSource: 'names' })
  })
})

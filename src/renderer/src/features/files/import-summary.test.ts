import { describe, expect, it } from 'vitest'
import type { ImportReport } from '../../midi/import-midi'
import { importReport } from '../../midi/testing/import-report'
import { importSummary } from './import-summary'

const FULL = { low: 0, high: 127 }
const summary = (changes: Partial<ImportReport>, keyRange: typeof FULL | null = FULL) =>
  importSummary(importReport(changes), keyRange)

const clamp = (measure: number, from: number, to: number) => ({ tick: 0, measure, from, to })
const meter = (measure: number, from: string, to: string | null) => ({ tick: 0, measure, from, to })
const rescaled = (from: number, to: number, factor: number) => ({
  rescaled: { from, to, factor },
})

describe('importSummary', () => {
  it('says only how many notes when nothing changed', () => {
    expect(summary({})).toEqual({ line: 'Imported 12 notes', details: [] })
    expect(summary({ notes: 1 }).line).toBe('Imported 1 note')
    expect(summary({ notes: 1204 }).line).toBe('Imported 1,204 notes')
  })

  it.each<[string, Partial<ImportReport>, string | null, string[]]>([
    [
      'overlaps',
      { overlapsTrimmed: 3 },
      '3 overlaps trimmed',
      ['3 notes overlapped another note of the same pitch and were trimmed or removed.'],
    ],
    [
      'one overlap',
      { overlapsTrimmed: 1 },
      '1 overlap trimmed',
      ['1 note overlapped another note of the same pitch and was trimmed or removed.'],
    ],
    [
      'pedal',
      { pedalExtended: 210 },
      'pedal folded into note lengths',
      ["Pedal: 210 notes were lengthened to the pedal's release."],
    ],
    [
      'one pedaled note',
      { pedalExtended: 1 },
      'pedal folded into note lengths',
      ["Pedal: 1 note was lengthened to the pedal's release."],
    ],
    [
      'halved',
      rescaled(480, 240, 0.5),
      'note lengths halved to fit the tempo limit',
      ['Tempo 480 BPM became 240 BPM, with notes half as long. It sounds the same.'],
    ],
    [
      'doubled',
      rescaled(8, 16, 2),
      'note lengths doubled to fit the tempo limit',
      ['Tempo 8 BPM became 16 BPM, with notes twice as long. It sounds the same.'],
    ],
    [
      'divided by 4',
      rescaled(1000, 250, 0.25),
      'note lengths divided by 4 to fit the tempo limit',
      ['Tempo 1,000 BPM became 250 BPM, with notes 4 times shorter. It sounds the same.'],
    ],
    [
      'multiplied by 4',
      rescaled(3, 12, 4),
      'note lengths multiplied by 4 to fit the tempo limit',
      ['Tempo 3 BPM became 12 BPM, with notes 4 times longer. It sounds the same.'],
    ],
    [
      'one tempo',
      { clampedTempos: [clamp(5, 480, 400)] },
      '1 tempo limited to 10–400 BPM',
      ['Measure 5: tempo 480 BPM changed to 400 BPM.'],
    ],
    [
      'two tempos',
      { clampedTempos: [clamp(5, 480.25, 400), clamp(9, 6, 10)] },
      '2 tempos limited to 10–400 BPM',
      [
        'Measure 5: tempo 480.25 BPM changed to 400 BPM.',
        'Measure 9: tempo 6 BPM changed to 10 BPM.',
      ],
    ],
    [
      'one meter',
      { convertedMeters: [meter(9, '5/1', '10/2')] },
      '5/1 converted to 10/2',
      ['Measure 9: meter 5/1 converted to 10/2.'],
    ],
    [
      'three meters',
      {
        convertedMeters: [
          meter(1, '5/1', '10/2'),
          meter(2, '3/32', '3/16'),
          meter(3, '6/32', '3/16'),
        ],
      },
      '3 meters converted',
      [
        'Measure 1: meter 5/1 converted to 10/2.',
        'Measure 2: meter 3/32 converted to 3/16.',
        'Measure 3: meter 6/32 converted to 3/16.',
      ],
    ],
    [
      'a skipped meter',
      { convertedMeters: [meter(9, '255/8', null)] },
      '1 meter left out',
      ["Measure 9: meter 255/8 isn't supported and was left out."],
    ],
    [
      'moved changes',
      { movedChanges: 2 },
      null,
      ['2 meter or key changes were moved to the next measure start.'],
    ],
    [
      'one moved change',
      { movedChanges: 1 },
      null,
      ['1 meter or key change was moved to the next measure start.'],
    ],
    ['drums', { drumNotes: 42 }, 'drums left out', ['42 drum notes were left out.']],
    ['one drum note', { drumNotes: 1 }, 'drums left out', ['1 drum note was left out.']],
    [
      'the length cap',
      { pastCap: 4 },
      '4 notes past the length limit',
      [
        '4 notes were past the longest length an arrangement can have, and were cut short or left out.',
      ],
    ],
    [
      'one note past the cap',
      { pastCap: 1 },
      '1 note past the length limit',
      [
        '1 note was past the longest length an arrangement can have, and was cut short or left out.',
      ],
    ],
    ['a split', { handSource: 'split' }, 'hands split at middle C', []],
    [
      'two parts',
      { handSource: 'two-parts' },
      null,
      ['Hands were set by pitch: the higher part is the right hand.'],
    ],
  ])('%s', (_name, changes, part, details) => {
    expect(summary(changes)).toEqual({
      line: part === null ? 'Imported 12 notes' : `Imported 12 notes · ${part}`,
      details,
    })
  })

  it('warns about notes the soundfont can’t play, once its range is known', () => {
    const wide = { lowestPitch: 20, highestPitch: 72 }
    const silent = {
      line: 'Imported 12 notes · some notes may be silent',
      details: ["Some notes are outside the soundfont's range and may be silent."],
    }
    expect(summary(wide, { low: 21, high: 108 })).toEqual(silent)
    expect(summary({ highestPitch: 109 }, { low: 21, high: 108 })).toEqual(silent)
    expect(summary(wide, null).details).toEqual([])
  })

  it('keeps everything in one order', () => {
    const { line } = summary({
      overlapsTrimmed: 3,
      pedalExtended: 5,
      clampedTempos: [clamp(1, 480, 400)],
      convertedMeters: [meter(1, '5/1', '10/2'), meter(2, '255/8', null)],
      drumNotes: 1,
      handSource: 'split',
    })
    expect(line).toBe(
      'Imported 12 notes · 3 overlaps trimmed · pedal folded into note lengths · 1 tempo limited to 10–400 BPM · 5/1 converted to 10/2 · 1 meter left out · drums left out · hands split at middle C',
    )
  })
})

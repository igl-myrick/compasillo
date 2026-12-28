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

const CLEAN = 'Imported 12 notes'
const WARNED = 'Imported 12 notes with warnings'

describe('importSummary', () => {
  it('says only how many notes when there is nothing to tell', () => {
    expect(summary({})).toEqual({ line: CLEAN, details: [] })
    expect(summary({ notes: 1 }).line).toBe('Imported 1 note')
    expect(summary({ notes: 1204 }).line).toBe('Imported 1,204 notes')
    expect(summary({ notes: 1, drumNotes: 1 }).line).toBe('Imported 1 note with warnings')
  })

  it.each<[string, Partial<ImportReport>, string[]]>([
    [
      'overlaps',
      { overlapsTrimmed: 3 },
      ['3 notes overlapped another note of the same pitch and were trimmed or removed.'],
    ],
    [
      'one overlap',
      { overlapsTrimmed: 1 },
      ['1 note overlapped another note of the same pitch and was trimmed or removed.'],
    ],
    [
      'limited tempos',
      { clampedTempos: [clamp(5, 480.25, 400), clamp(9, 6, 10)] },
      [
        'Measure 5: tempo 480.25 BPM changed to 400 BPM.',
        'Measure 9: tempo 6 BPM changed to 10 BPM.',
      ],
    ],
    [
      'a meter left out',
      { convertedMeters: [meter(9, '255/8', null)] },
      ["Measure 9: meter 255/8 isn't supported and was left out."],
    ],
    [
      'moved changes',
      { movedChanges: 2 },
      ['2 meter or key changes were moved to the next measure start.'],
    ],
    [
      'one moved change',
      { movedChanges: 1 },
      ['1 meter or key change was moved to the next measure start.'],
    ],
    ['drums', { drumNotes: 42 }, ['42 drum notes were left out.']],
    ['one drum note', { drumNotes: 1 }, ['1 drum note was left out.']],
    [
      'the length cap',
      { pastCap: 4 },
      ['4 notes past the length limit were cut short or left out.'],
    ],
    [
      'one note past the cap',
      { pastCap: 1 },
      ['1 note past the length limit was cut short or left out.'],
    ],
  ])('warns about %s', (_name, changes, details) => {
    expect(summary(changes)).toEqual({ line: WARNED, details })
  })

  it.each<[string, Partial<ImportReport>, string[]]>([
    ['pedal', { pedalExtended: 210 }, ['The pedal was folded into note lengths.']],
    [
      'halved',
      rescaled(480, 240, 0.5),
      ['Tempo changed from 480 to 240, with note lengths halved to match.'],
    ],
    [
      'doubled',
      rescaled(8, 16, 2),
      ['Tempo changed from 8 to 16, with note lengths doubled to match.'],
    ],
    [
      'divided by 4',
      rescaled(1000, 250, 0.25),
      ['Tempo changed from 1,000 to 250, with note lengths divided by 4 to match.'],
    ],
    [
      'multiplied by 4',
      rescaled(3, 12, 4),
      ['Tempo changed from 3 to 12, with note lengths multiplied by 4 to match.'],
    ],
    [
      'converted meters',
      { convertedMeters: [meter(1, '5/1', '10/2'), meter(2, '3/32', '3/16')] },
      ['Measure 1: meter 5/1 converted to 10/2.', 'Measure 2: meter 3/32 converted to 3/16.'],
    ],
    ['a split', { handSource: 'split' }, ['Hands were split at middle C.']],
    ['two parts', { handSource: 'two-parts' }, ['The higher part was set as the right hand.']],
  ])('mentions %s without a warning', (_name, changes, details) => {
    expect(summary(changes)).toEqual({ line: CLEAN, details })
  })

  it('warns about notes the soundfont can’t play, once its range is known', () => {
    const wide = { lowestPitch: 20, highestPitch: 72 }
    const silent = {
      line: WARNED,
      details: ["Some notes are outside the soundfont's range and may be silent."],
    }
    expect(summary(wide, { low: 21, high: 108 })).toEqual(silent)
    expect(summary({ highestPitch: 109 }, { low: 21, high: 108 })).toEqual(silent)
    expect(summary(wide, null)).toEqual({ line: CLEAN, details: [] })
  })

  it('puts warnings before everything else', () => {
    const { line, details } = summary({
      pedalExtended: 5,
      convertedMeters: [meter(1, '5/1', '10/2'), meter(2, '255/8', null)],
      drumNotes: 2,
      handSource: 'split',
    })
    expect(line).toBe(WARNED)
    expect(details).toEqual([
      "Measure 2: meter 255/8 isn't supported and was left out.",
      '2 drum notes were left out.',
      'The pedal was folded into note lengths.',
      'Measure 1: meter 5/1 converted to 10/2.',
      'Hands were split at middle C.',
    ])
  })
})

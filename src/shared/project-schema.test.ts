import { describe, expect, it } from 'vitest'
import { MAX_TICK } from './constants'
import {
  keyChangeSchema,
  meterSchema,
  noteSchema,
  projectSchemaV1,
  showcaseSchema,
  tempoChangeSchema,
  trackSchema,
} from './project-schema'

const minimalProject = () => ({
  format: 'compasillo-project',
  schemaVersion: 1,
  title: 'Song',
  layout: 88,
  tempoChanges: [{ tick: 0, bpm: 120 }],
  meterChanges: [{ tick: 0, numerator: 4, denominator: 4 }],
  keyChanges: [{ tick: 0, tonic: 'C', mode: 'major' }],
  tracks: [
    {
      id: 't1',
      name: 'Piano',
      notes: [
        { id: 'n1', pitch: 60, startTick: 0, durationTicks: 480, velocity: 80, hand: 'right' },
      ],
    },
  ],
  showcase: {
    titleCard: false,
    noteNames: false,
    guideLines: true,
    handBars: false,
    effect: 'none',
    background: 'midnight',
    fallSeconds: 3,
  },
})

const note = { id: 'n1', pitch: 60, startTick: 0, durationTicks: 480, velocity: 80, hand: null }

describe('projectSchemaV1', () => {
  it('parses a minimal valid project', () => {
    expect(projectSchemaV1.safeParse(minimalProject()).success).toBe(true)
  })

  it('rejects a project whose first tempo change is not at tick 0', () => {
    const p = minimalProject()
    p.tempoChanges = [{ tick: 480, bpm: 120 }]
    expect(projectSchemaV1.safeParse(p).success).toBe(false)
  })

  it('rejects marker ticks that are not strictly increasing', () => {
    const p = minimalProject()
    p.tempoChanges = [
      { tick: 0, bpm: 120 },
      { tick: 0, bpm: 90 },
    ]
    expect(projectSchemaV1.safeParse(p).success).toBe(false)
  })

  it('rejects an empty title', () => {
    expect(projectSchemaV1.safeParse({ ...minimalProject(), title: '  ' }).success).toBe(false)
  })

  it('rejects a finger field on a note', () => {
    const p = minimalProject()
    const track = p.tracks[0]
    if (!track) throw new Error('fixture')
    track.notes = [{ ...note, hand: 'right', finger: 1 } as (typeof track.notes)[number]]
    expect(projectSchemaV1.safeParse(p).success).toBe(false)
  })
})

describe('meterSchema', () => {
  it('rejects a numerator above 31 without groups', () => {
    expect(meterSchema.safeParse({ numerator: 32, denominator: 4 }).success).toBe(false)
  })
  it('accepts a grouped numerator above 31', () => {
    const m = { numerator: 33, denominator: 8, groups: [12, 11, 10] }
    expect(meterSchema.safeParse(m).success).toBe(true)
  })
  it('rejects groups that do not sum to the numerator', () => {
    expect(meterSchema.safeParse({ numerator: 7, denominator: 8, groups: [3, 3] }).success).toBe(
      false,
    )
  })
  it('rejects fewer than two groups', () => {
    expect(meterSchema.safeParse({ numerator: 8, denominator: 8, groups: [8] }).success).toBe(false)
  })
  it('rejects denominator 32', () => {
    expect(meterSchema.safeParse({ numerator: 4, denominator: 32 }).success).toBe(false)
  })
})

describe('tempoChangeSchema', () => {
  it.each([9.99, 120.333])('rejects bpm %s', (bpm) => {
    expect(tempoChangeSchema.safeParse({ tick: 0, bpm }).success).toBe(false)
  })
  it.each([120.33, 400])('accepts bpm %s', (bpm) => {
    expect(tempoChangeSchema.safeParse({ tick: 0, bpm }).success).toBe(true)
  })
})

describe('noteSchema', () => {
  it('rejects a fractional start tick', () => {
    expect(noteSchema.safeParse({ ...note, startTick: 1.5 }).success).toBe(false)
  })
  it('rejects a zero duration', () => {
    expect(noteSchema.safeParse({ ...note, durationTicks: 0 }).success).toBe(false)
  })
  it('rejects velocity 0', () => {
    expect(noteSchema.safeParse({ ...note, velocity: 0 }).success).toBe(false)
  })
})

describe('keyChangeSchema', () => {
  it('rejects D# major', () => {
    expect(keyChangeSchema.safeParse({ tick: 0, tonic: 'D#', mode: 'major' }).success).toBe(false)
  })
  it('accepts D# minor', () => {
    expect(keyChangeSchema.safeParse({ tick: 0, tonic: 'D#', mode: 'minor' }).success).toBe(true)
  })
})

describe('showcaseSchema', () => {
  const base = minimalProject().showcase
  it.each(['deepSea', 'aurora'])('accepts background %s', (background) => {
    expect(showcaseSchema.safeParse({ ...base, background }).success).toBe(true)
  })
  it('rejects an empty background', () => {
    expect(showcaseSchema.safeParse({ ...base, background: '' }).success).toBe(false)
  })
  it('rejects the old background shape', () => {
    expect(showcaseSchema.safeParse({ ...base, background: { kind: 'solid' } }).success).toBe(false)
  })
})

describe('trackSchema', () => {
  const track = { id: 't1', name: 'Piano', notes: [] }
  it.each([{ left: '#f4a259' }, {}])('accepts handColors %j', (handColors) => {
    expect(trackSchema.safeParse({ ...track, handColors }).success).toBe(true)
  })
  it.each([{ left: 'orange' }, { left: '#F4A259' }, { thumb: '#000000' }])(
    'rejects handColors %j',
    (handColors) => {
      expect(trackSchema.safeParse({ ...track, handColors }).success).toBe(false)
    },
  )
})

describe('MAX_TICK, the length cap', () => {
  it('is the largest MIDI delta time', () => {
    expect(MAX_TICK).toBe(2 ** 28 - 1)
  })
  it('accepts a note that ends exactly at the cap', () => {
    expect(
      noteSchema.safeParse({ ...note, startTick: MAX_TICK - 480, durationTicks: 480 }).success,
    ).toBe(true)
  })
  it('rejects a note that ends past the cap', () => {
    expect(
      noteSchema.safeParse({ ...note, startTick: MAX_TICK - 480, durationTicks: 481 }).success,
    ).toBe(false)
  })
  it('rejects a marker past the cap', () => {
    expect(tempoChangeSchema.safeParse({ tick: MAX_TICK + 1, bpm: 120 }).success).toBe(false)
  })
})

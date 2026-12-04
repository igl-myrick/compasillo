import { describe, expect, it } from 'vitest'
import { projectSchemaV1 } from '@shared/project-schema'
import { createProject } from './factory'
import { sequentialIds } from './ids'

describe('createProject', () => {
  it('builds the default project', () => {
    expect(createProject({}, sequentialIds('id'))).toEqual({
      format: 'compasillo-project',
      schemaVersion: 1,
      title: 'Untitled',
      layout: 88,
      tempoChanges: [{ tick: 0, bpm: 120 }],
      meterChanges: [{ tick: 0, numerator: 4, denominator: 4 }],
      keyChanges: [{ tick: 0, tonic: 'C', mode: 'major' }],
      tracks: [{ id: 'id1', name: 'Piano', notes: [] }],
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
  })

  it('produces a project the schema accepts', () => {
    const p = createProject(
      {
        title: 'Song',
        composer: 'A',
        layout: 61,
        meter: { numerator: 7, denominator: 8, groups: [2, 2, 3] },
        bpm: 96.5,
        key: { tonic: 'Eb', mode: 'major' },
      },
      sequentialIds('id'),
    )
    expect(projectSchemaV1.safeParse(p).success).toBe(true)
  })

  it('falls back to Untitled for a blank title', () => {
    expect(createProject({ title: '   ' }, sequentialIds('id')).title).toBe('Untitled')
  })

  it('yields sequential ids', () => {
    const next = sequentialIds('n')
    expect([next(), next()]).toEqual(['n1', 'n2'])
  })
})

describe('createProject options', () => {
  it('rounds the BPM to two decimals', () => {
    const p = createProject({ bpm: 90.456 }, sequentialIds('id'))
    expect(p.tempoChanges[0]?.bpm).toBe(90.46)
    expect(projectSchemaV1.safeParse(p).success).toBe(true)
  })
  it('trims text fields and leaves out blank ones', () => {
    const p = createProject(
      { title: '  Song  ', composer: '   ', arranger: ' Someone ' },
      sequentialIds('id'),
    )
    expect(p.title).toBe('Song')
    expect('composer' in p).toBe(false)
    expect(p.arranger).toBe('Someone')
  })
  it.each([
    ['a BPM out of range', { bpm: 5 }],
    ['a meter that is not allowed', { meter: { numerator: 32, denominator: 4 as const } }],
    ['an unknown key', { key: { tonic: 'D#', mode: 'major' as const } }],
  ])('throws for %s rather than build a project that will not save', (_name, options) => {
    expect(() => createProject(options, sequentialIds('id'))).toThrow(RangeError)
  })
})

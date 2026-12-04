import { describe, expect, it } from 'vitest'
import { createProject } from './factory'
import { sequentialIds } from './ids'
import type { Note, Project } from './types'
import { checkInvariants } from './validate'

const note = (id: string, pitch: number): Note => ({
  id,
  pitch,
  startTick: 0,
  durationTicks: 480,
  velocity: 80,
  hand: null,
})

const base = (): Project => createProject({}, sequentialIds('t'))
const kinds = (p: Project) => checkInvariants(p).map((v) => v.invariant)

describe('checkInvariants', () => {
  it('accepts a factory project', () => {
    expect(checkInvariants(base())).toEqual([])
  })
  it('flags a pitch outside the layout', () => {
    const p = base()
    p.tracks[0]?.notes.push(note('a', 20))
    expect(kinds(p)).toEqual(['pitch-in-layout'])
  })
  it('flags a meter change off a measure start', () => {
    const p = base()
    p.meterChanges.push({ tick: 1000, numerator: 3, denominator: 4 })
    expect(kinds(p)).toEqual(['marker-on-measure-start'])
  })
  it('accepts a meter change on a measure start', () => {
    const p = base()
    p.meterChanges.push({ tick: 1920, numerator: 3, denominator: 4 })
    p.keyChanges.push({ tick: 3360, tonic: 'G', mode: 'major' })
    expect(kinds(p)).toEqual([])
  })
  it('flags a key change off a measure start', () => {
    const p = base()
    p.keyChanges.push({ tick: 1000, tonic: 'G', mode: 'major' })
    expect(kinds(p)).toEqual(['marker-on-measure-start'])
  })
  it('flags duplicate note ids across tracks', () => {
    const p = base()
    p.tracks[0]?.notes.push(note('a', 60))
    p.tracks.push({ id: 't2', name: 'Second', notes: [note('a', 62)] })
    expect(kinds(p)).toEqual(['unique-note-ids'])
  })
  it('flags duplicate track ids', () => {
    const p = base()
    p.tracks.push({ id: 't1', name: 'Second', notes: [] })
    expect(kinds(p)).toEqual(['unique-track-ids'])
  })
})

import { describe, expect, it } from 'vitest'
import { TONICS } from '@shared/project-schema'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import { microsPerQuarter } from '../model/time/tempo'
import type { Hand, KeyChange, Project } from '../model/types'
import { exportMidi } from './export-midi'
import { importMidi } from './import-midi'
import { comparable, unchanged } from './testing/comparable'

const again = (project: Project) => {
  const result = importMidi(exportMidi(project), project.title, sequentialIds('again'))
  if (!result.ok) throw new Error(result.error)
  return result
}

const withNotes = (changes: Partial<Project>, hands: Hand[] = ['right', 'left', null]): Project => {
  const newId = sequentialIds('p')
  const base = createProject({ title: 'Song', layout: 88 }, newId)
  const notes = hands.map((hand, i) => ({
    id: newId(),
    // The left hand above the right, so only the names can tell them apart.
    pitch: 60 + i * 5,
    startTick: i * 100,
    durationTicks: 333,
    velocity: 40 + i,
    hand,
  }))
  return { ...base, tracks: base.tracks.map((t) => ({ ...t, notes })), ...changes }
}

describe('a project exported and imported again', () => {
  it.each<[string, Hand[]]>([
    ['all three hands', ['right', 'left', null]],
    ['both hands', ['right', 'left']],
    ['only the left hand', ['left', 'left']],
    ['only notes with no hand', [null, null]],
  ])('keeps %s', (_name, hands) => {
    const project = withNotes({}, hands)
    const { project: back, report } = again(project)
    expect(comparable(back)).toEqual(comparable(project))
    expect(report).toMatchObject({ ...unchanged, handSource: 'names' })
  })

  it('keeps all 30 keys', () => {
    const keyChanges = (['major', 'minor'] as const)
      .flatMap((mode) => TONICS[mode].map((tonic) => ({ tonic, mode })))
      .map((key, i): KeyChange => ({ tick: i * 1920, ...key }))
    expect(keyChanges).toHaveLength(30)
    const { project: back } = again(withNotes({ keyChanges }))
    expect(back.keyChanges).toEqual(keyChanges)
  })

  it('keeps meters, and a tempo change in the middle of a measure', () => {
    const project = withNotes({
      tempoChanges: [
        { tick: 0, bpm: 97.35 },
        { tick: 701, bpm: 400 },
        { tick: 1000, bpm: 10 },
      ],
      meterChanges: [
        { tick: 0, numerator: 3, denominator: 2 },
        { tick: 2880, numerator: 33, denominator: 16, groups: [17, 16] },
      ],
    })
    const { project: back, report } = again(project)
    expect(comparable(back)).toEqual(comparable(project))
    expect(report).toMatchObject(unchanged)
  })

  it('keeps every tempo from 10 to 400 BPM', () => {
    for (let hundredths = 1000; hundredths <= 40_000; hundredths += 137) {
      const bpm = hundredths / 100
      const { project: back } = again(withNotes({ tempoChanges: [{ tick: 0, bpm }] }))
      expect(back.tempoChanges.map((t) => microsPerQuarter(t.bpm))).toEqual([microsPerQuarter(bpm)])
    }
  })
})

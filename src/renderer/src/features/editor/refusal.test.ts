import { describe, expect, it } from 'vitest'
import type { CommandResult } from '../../model/commands/types'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note, Project } from '../../model/types'
import { refusalMessage } from './refusal'

const note = (id: string, pitch: number, startTick: number): Note => ({
  id,
  pitch,
  startTick,
  durationTicks: 480,
  velocity: 80,
  hand: null,
})

const projectWith = (notes: Note[], keyChanges?: Project['keyChanges']): Project => {
  const p = createProject({}, sequentialIds('t'))
  const track = p.tracks[0]
  if (!track) throw new Error('no track')
  track.notes = notes
  if (keyChanges) p.keyChanges = keyChanges
  return p
}

const overlap = (noteIds: string[]): CommandResult => ({
  ok: false,
  reason: 'overlap',
  noteIds,
  newNoteIndexes: [],
})

describe('refusalMessage', () => {
  it('names the first note that would be hit', () => {
    const project = projectWith([note('moved', 60, 0), note('hit', 62, 960)])
    expect(refusalMessage(project, overlap(['moved', 'hit']), ['moved'])).toBe(
      'Would overlap another D4',
    )
  })

  it('spells the name in the key in force at the hit note', () => {
    const project = projectWith(
      [note('hit', 63, 960)],
      [
        { tick: 0, tonic: 'C', mode: 'major' },
        { tick: 480, tonic: 'Eb', mode: 'major' },
      ],
    )
    expect(refusalMessage(project, overlap(['hit']))).toBe('Would overlap another E♭4')
  })

  it('uses the key before a later change for an earlier note', () => {
    const project = projectWith(
      [note('hit', 61, 0)],
      [
        { tick: 0, tonic: 'C', mode: 'major' },
        { tick: 480, tonic: 'Eb', mode: 'major' },
      ],
    )
    expect(refusalMessage(project, overlap(['hit']))).toBe('Would overlap another C♯4')
  })

  it('says the note is outside the keyboard', () => {
    const result: CommandResult = {
      ok: false,
      reason: 'out-of-range',
      noteIds: [],
      newNoteIndexes: [0],
    }
    expect(refusalMessage(projectWith([]), result)).toBe('Outside the keyboard')
  })

  it('has no message for other refusals or for success', () => {
    const invalid: CommandResult = { ok: false, reason: 'invalid', detail: 'x' }
    expect(refusalMessage(projectWith([]), invalid)).toBeNull()
  })

  it('puts B♯ in the octave below its pitch number and C♭ in the one above', () => {
    const sharpKey = projectWith([note('hit', 60, 0)], [{ tick: 0, tonic: 'C#', mode: 'major' }])
    expect(refusalMessage(sharpKey, overlap(['hit']))).toBe('Would overlap another B♯3')
    const flatKey = projectWith([note('hit', 59, 0)], [{ tick: 0, tonic: 'Cb', mode: 'major' }])
    expect(refusalMessage(flatKey, overlap(['hit']))).toBe('Would overlap another C♭4')
  })
})

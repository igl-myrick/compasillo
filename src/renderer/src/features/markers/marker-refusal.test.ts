import { describe, expect, it } from 'vitest'
import '../../model/immer'
import { changeMeterChange, changeTempoChange } from '../../model/commands/markers'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Project } from '../../model/types'
import { markerRefusalMessage } from './marker-refusal'

const ctx = { newId: sequentialIds('n') }

// As in the model's markers test: a re-bar that lands a key change on another.
const fixture = (): Project => {
  const p = createProject({}, sequentialIds('t'))
  p.meterChanges = [
    { tick: 0, numerator: 4, denominator: 4 },
    { tick: 1920, numerator: 2, denominator: 4 },
  ]
  p.keyChanges = [
    { tick: 0, tonic: 'C', mode: 'major' },
    { tick: 2880, tonic: 'G', mode: 'major' },
    { tick: 3840, tonic: 'D', mode: 'major' },
  ]
  return p
}

describe('markerRefusalMessage', () => {
  it('names the change that would land on another, at its current measure', () => {
    const p = fixture()
    const result = changeMeterChange(
      p,
      { tick: 1920, meter: { numerator: 4, denominator: 4 } },
      ctx,
    )
    expect(markerRefusalMessage(p, result)).toBe(
      'Would move the key change at measure 3 onto another',
    )
  })

  it('says nothing for other results', () => {
    const p = fixture()
    expect(markerRefusalMessage(p, changeTempoChange(p, { tick: 0, bpm: 90 }, ctx))).toBeNull()
    expect(markerRefusalMessage(p, changeTempoChange(p, { tick: 0, bpm: 5 }, ctx))).toBeNull()
  })
})

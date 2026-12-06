import { describe, expect, it } from 'vitest'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Project } from '../../model/types'
import { arrowDelta } from './nudge'

const empty = (): Project => createProject({}, sequentialIds('t'))

const withNotes = (project: Project, startTick: number): Project => {
  const track = project.tracks[0]
  if (!track) throw new Error('no track')
  return {
    ...project,
    tracks: [
      {
        ...track,
        notes: [
          { id: 'n1', pitch: 60, startTick, durationTicks: 480, velocity: 80, hand: null },
          {
            id: 'n2',
            pitch: 62,
            startTick: startTick + 960,
            durationTicks: 480,
            velocity: 80,
            hand: null,
          },
        ],
      },
    ],
  }
}

const delta = (deltaTick: number, deltaPitch: number) => ({ deltaTick, deltaPitch })

describe('arrowDelta', () => {
  it('falling: up is later, down is earlier, right is up in pitch', () => {
    const p = empty()
    expect(arrowDelta('ArrowUp', 'falling', false, p, [], 'eighth')).toEqual(delta(240, 0))
    expect(arrowDelta('ArrowDown', 'falling', false, p, [], 'eighth')).toEqual(delta(-240, 0))
    expect(arrowDelta('ArrowRight', 'falling', false, p, [], 'eighth')).toEqual(delta(0, 1))
    expect(arrowDelta('ArrowLeft', 'falling', false, p, [], 'eighth')).toEqual(delta(0, -1))
  })

  it('roll: right is later, left is earlier, up is up in pitch', () => {
    const p = empty()
    expect(arrowDelta('ArrowUp', 'roll', false, p, [], 'eighth')).toEqual(delta(0, 1))
    expect(arrowDelta('ArrowDown', 'roll', false, p, [], 'quarter')).toEqual(delta(0, -1))
    expect(arrowDelta('ArrowRight', 'roll', false, p, [], 'quarter')).toEqual(delta(480, 0))
    expect(arrowDelta('ArrowLeft', 'roll', false, p, [], 'eighth-triplet')).toEqual(delta(-160, 0))
  })

  it('far moves an octave in pitch', () => {
    expect(arrowDelta('ArrowLeft', 'falling', true, empty(), [], 'eighth')).toEqual(delta(0, -12))
    expect(arrowDelta('ArrowUp', 'roll', true, empty(), [], 'eighth')).toEqual(delta(0, 12))
  })

  it('far in time moves by the measure of the earliest selected note', () => {
    const p = withNotes(
      { ...empty(), meterChanges: [{ tick: 0, numerator: 3, denominator: 4 }] },
      100,
    )
    expect(arrowDelta('ArrowRight', 'roll', true, p, ['n2', 'n1'], 'eighth')).toEqual(
      delta(1440, 0),
    )
    expect(arrowDelta('ArrowLeft', 'roll', true, p, ['n1'], 'eighth')).toEqual(delta(-1440, 0))
  })

  it('is zero for a key that is not an arrow', () => {
    expect(arrowDelta('a', 'roll', false, empty(), [], 'eighth')).toEqual(delta(0, 0))
  })
})

import { describe, expect, it } from 'vitest'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Project } from '../../model/types'
import { blockerText, layoutBlockers } from './layout-check'

const projectWithNotes = (notes: { id: string; pitch: number; startTick: number }[]): Project => {
  const p = createProject({}, sequentialIds('t'))
  const track = p.tracks[0]
  if (!track) throw new Error('fixture')
  track.notes = notes.map((n) => ({ ...n, durationTicks: 480, velocity: 80, hand: null }))
  return p
}

// 4/4 throughout: measure N starts at 1920 × (N − 1).
const low = projectWithNotes([
  { id: 'late', pitch: 30, startTick: 1920 * 8 + 480 },
  { id: 'early', pitch: 30, startTick: 1920 * 3 },
  { id: 'inside', pitch: 60, startTick: 0 },
])

describe('layoutBlockers', () => {
  it('names the notes a smaller keyboard would lose, and their measures', () => {
    const b = layoutBlockers(low, 61)
    expect(b).toEqual({ noteIds: ['late', 'early'], firstMeasure: 4, lastMeasure: 9 })
    expect(b && blockerText(b, 61)).toBe('2 notes are outside 61 keys (measures 4–9).')
  })

  it('is null when every note fits', () => {
    expect(layoutBlockers(low, 88)).toBeNull()
  })
})

describe('blockerText', () => {
  it('has a form for one note', () => {
    const b = layoutBlockers(projectWithNotes([{ id: 'a', pitch: 30, startTick: 5760 }]), 61)
    expect(b && blockerText(b, 61)).toBe('1 note is outside 61 keys (measure 4).')
  })

  it('names one measure once when several notes share it', () => {
    const b = layoutBlockers(
      projectWithNotes([
        { id: 'a', pitch: 30, startTick: 5760 },
        { id: 'b', pitch: 5, startTick: 5760 },
      ]),
      61,
    )
    expect(b && blockerText(b, 61)).toBe('2 notes are outside 61 keys (measure 4).')
  })
})

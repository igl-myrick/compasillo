import { describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import type { Note, Project } from '../model/types'
import { cardOpacity, showcaseTimeline } from './showcase-timeline'

const note = (startTick: number, durationTicks = 480): Note => ({
  id: `n${String(startTick)}`,
  pitch: 60,
  startTick,
  durationTicks,
  velocity: 80,
  hand: 'right',
})

/** 120 BPM unless told otherwise. */
const project = (
  notes: Note[],
  showcase: Partial<Project['showcase']> = {},
  tempoChanges = [{ tick: 0, bpm: 120 }],
): Project => {
  const base = createProject({}, sequentialIds('p'))
  const [track] = base.tracks
  if (!track) throw new Error('no track')
  return {
    ...base,
    tempoChanges,
    tracks: [{ ...track, notes }],
    showcase: { ...base.showcase, titleCard: false, fallSeconds: 3, ...showcase },
  }
}

describe('showcaseTimeline', () => {
  it('turns the fall time into ticks at the opening tempo', () => {
    const tempos = [
      { tick: 0, bpm: 120 },
      { tick: 1920, bpm: 60 },
    ]
    expect(showcaseTimeline(project([note(0)], {}, tempos)).fallTicks).toBe(2880)
  })

  it('leads in by one screen before the first note, and never skips opening rests', () => {
    expect(showcaseTimeline(project([note(0)])).leadInTick).toBe(-2880)
    expect(showcaseTimeline(project([note(3840), note(1920)])).leadInTick).toBe(-960)
    expect(showcaseTimeline(project([note(9600)])).leadInTick).toBe(0)
    expect(showcaseTimeline(project([])).leadInTick).toBe(0)
  })

  it('starts at the lead-in, or at the title card before it', () => {
    expect(showcaseTimeline(project([note(0)])).startTick).toBe(-2880)
    const { startTick } = showcaseTimeline(project([note(0)], { titleCard: true }))
    expect(startTick).toBeCloseTo(-2880 - 3456, 6)
  })

  it('ends two seconds after the last note, at the tempo there', () => {
    expect(showcaseTimeline(project([note(3360)])).endTick).toBeCloseTo(5760, 6)
    const slower = [
      { tick: 0, bpm: 120 },
      { tick: 3840, bpm: 60 },
    ]
    expect(showcaseTimeline(project([note(3360)], {}, slower)).endTick).toBeCloseTo(4800, 6)
  })
})

describe('cardOpacity', () => {
  it('holds for 3 s, then fades over 0.6 s', () => {
    const p = project([note(0)], { titleCard: true })
    const t = showcaseTimeline(p)
    const at = (seconds: number): number => cardOpacity(p, t, t.startTick + seconds * 960)
    expect(at(0)).toBe(1)
    expect(at(2.9)).toBe(1)
    expect(at(3.3)).toBeCloseTo(0.5, 6)
    expect(cardOpacity(p, t, t.leadInTick)).toBeCloseTo(0, 6)
    expect(cardOpacity(p, t, 960)).toBe(0)
  })

  it('is 0 without a card', () => {
    const p = project([note(0)])
    const t = showcaseTimeline(p)
    expect(cardOpacity(p, t, t.startTick)).toBe(0)
  })
})

// A hard case for drawing: far denser than most piano music, with every Showcase
// extra on. The same notes every time, from a fixed seed.
import { createProject } from '../../src/renderer/src/model/factory'
import type { Note, Project } from '../../src/renderer/src/model/types'

const MINUTES = 3
const TICKS_PER_SECOND = 960
/** Per hand, so 40 a second in all. */
const NOTES_PER_SECOND = 20
const STEP = TICKS_PER_SECOND / NOTES_PER_SECOND

const HANDS = [
  { hand: 'left', low: 21, high: 59 },
  { hand: 'right', low: 60, high: 108 },
] as const

export const denseProject = (): Project => {
  let seed = 7
  const random = (max: number): number => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
    // The low bits of this generator repeat quickly.
    return Math.floor((seed / 2_147_483_648) * max)
  }
  const notes: Note[] = []
  const freeFrom = new Map<number, number>()
  const steps = (MINUTES * 60 * TICKS_PER_SECOND) / STEP
  for (let step = 0; step < steps; step++) {
    const startTick = step * STEP
    for (const { hand, low, high } of HANDS) {
      let pitch = low + random(high - low + 1)
      // Two notes of one pitch never overlap; move on to a key that's free.
      while ((freeFrom.get(pitch) ?? 0) > startTick) pitch = pitch === high ? low : pitch + 1
      const durationTicks = STEP * (1 + random(8))
      freeFrom.set(pitch, startTick + durationTicks)
      notes.push({
        id: `n${String(notes.length)}`,
        pitch,
        startTick,
        durationTicks,
        velocity: 50 + random(50),
        hand,
      })
    }
  }
  const base = createProject({ title: 'Dense', bpm: 120 }, () => 'track')
  return {
    ...base,
    tracks: base.tracks.map((t) => ({ ...t, notes })),
    showcase: {
      ...base.showcase,
      titleCard: true,
      noteNames: true,
      guideLines: true,
      handBars: true,
      effect: 'keyGlow',
      background: 'dusk',
      fallSeconds: 5,
    },
  }
}

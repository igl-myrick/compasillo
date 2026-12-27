import type { Note, Project, TempoChange } from '../model/types'
import { inForce } from '../model/time/changes'
import { tickToSeconds } from '../model/time/tempo'
import type { AudioEngine } from './engine'

// Long enough to judge a pitch, short enough that auditioning never drones.
const MAX_SECONDS = 1
const MAX_NOTES = 8

type AuditionNote = Pick<Note, 'pitch' | 'velocity' | 'durationTicks' | 'startTick'>

/** Length at the tempo in force at the note's start (a long note is only a preview). */
const lengthSeconds = (tempos: readonly TempoChange[], note: AuditionNote): number => {
  const tempo = inForce(tempos, note.startTick)
  if (!tempo) return MAX_SECONDS
  return tickToSeconds([{ ...tempo, tick: 0 }], note.durationTicks)
}

export const createAuditioner = (
  engine: AudioEngine,
  setTimer: (cb: () => void, ms: number) => unknown,
): { play(notes: readonly AuditionNote[], project: Project): void; stop(): void } => {
  let generation = 0
  let sounding: number[] = []

  const stop = (): void => {
    // Bumping the generation turns timers already scheduled into no-ops.
    generation++
    for (const pitch of sounding) engine.noteOff(pitch)
    sounding = []
  }

  return {
    stop,
    play(notes, project) {
      if (!engine.ready) return
      stop()
      const chosen = [...notes].sort((a, b) => a.pitch - b.pitch).slice(0, MAX_NOTES)
      const mine = generation
      for (const note of chosen) {
        engine.noteOn(note.pitch, note.velocity)
        sounding.push(note.pitch)
        const ms = Math.min(MAX_SECONDS, lengthSeconds(project.tempoChanges, note)) * 1000
        setTimer(() => {
          if (mine !== generation) return
          engine.noteOff(note.pitch)
          sounding = sounding.filter((p) => p !== note.pitch)
        }, ms)
      }
    },
  }
}

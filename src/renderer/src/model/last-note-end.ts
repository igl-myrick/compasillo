import type { Project } from './types'

/** The tick where the last note stops sounding; 0 without notes. */
export const lastNoteEnd = (project: Project): number => {
  let end = 0
  for (const track of project.tracks) {
    for (const n of track.notes) end = Math.max(end, n.startTick + n.durationTicks)
  }
  return end
}

// Arrow keys on the selection. This is the one place an arrow is mapped to an axis
// (UI_SPEC §10.1): the falling view runs time vertically, the roll horizontally.
import { GRID_TICKS, type GridId } from '../../model/grid'
import { measureLengthTicks } from '../../model/time/meter'
import type { Project } from '../../model/types'
import type { Orientation } from '../../render/transform'

export type NudgeDelta = { deltaTick: number; deltaPitch: number }

const OCTAVE = 12

// Which way each arrow points on the screen's time axis and pitch axis.
// +1 is later in time / up in pitch.
const FALLING: Record<string, { time?: 1 | -1; pitch?: 1 | -1 }> = {
  ArrowUp: { time: 1 },
  ArrowDown: { time: -1 },
  ArrowRight: { pitch: 1 },
  ArrowLeft: { pitch: -1 },
}
const ROLL: Record<string, { time?: 1 | -1; pitch?: 1 | -1 }> = {
  ArrowRight: { time: 1 },
  ArrowLeft: { time: -1 },
  ArrowUp: { pitch: 1 },
  ArrowDown: { pitch: -1 },
}

/**
 * The length of the measure holding the earliest selected note's start, taken from the
 * meter in force there. Forward and backward both use this same length, and a measure
 * cut short by a meter change counts as a full one: simple, and predictable on a
 * keyboard.
 */
export const farTimeStep = (project: Project, selection: readonly string[]): number => {
  const ids = new Set(selection)
  const starts = project.tracks.flatMap((t) =>
    t.notes.filter((n) => ids.has(n.id)).map((n) => n.startTick),
  )
  const earliest = starts.length > 0 ? Math.min(...starts) : 0
  let meter = project.meterChanges[0]
  for (const change of project.meterChanges) {
    if (change.tick <= earliest) meter = change
  }
  return meter ? measureLengthTicks(meter) : 0
}

/**
 * One step is a grid value in time or a semitone in pitch, whether snap is on or off.
 * Far is an octave in pitch, or a measure in time.
 */
export const arrowDelta = (
  key: string,
  orientation: Orientation,
  far: boolean,
  project: Project,
  selection: readonly string[],
  grid: GridId,
): NudgeDelta => {
  const dir = (orientation === 'falling' ? FALLING : ROLL)[key]
  if (!dir) return { deltaTick: 0, deltaPitch: 0 }
  const timeStep = far ? farTimeStep(project, selection) : GRID_TICKS[grid]
  return {
    deltaTick: (dir.time ?? 0) * timeStep,
    deltaPitch: (dir.pitch ?? 0) * (far ? OCTAVE : 1),
  }
}

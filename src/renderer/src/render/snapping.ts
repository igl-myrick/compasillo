// Snapping in ticks, independent of view orientation. Grid points restart at each
// measure start, so meters whose measure isn't a multiple of the grid stay aligned.
import { GRID_TICKS, type GridId, type GridSetting } from '../model/grid'
import { nextMeasureStartAtOrAfter, positionAt } from '../model/time/meter'
import type { MeterChange } from '../model/types'

/** Nearest grid point in the measure, or the next measure start; ties go earlier. */
export const snapStartTick = (
  meters: readonly MeterChange[],
  tick: number,
  grid: GridSetting,
): number => {
  if (grid === 'none') return Math.max(0, Math.round(tick))
  if (tick <= 0) return 0
  const step = GRID_TICKS[grid]
  const { measureStartTick } = positionAt(meters, tick)
  const measureEnd = nextMeasureStartAtOrAfter(meters, measureStartTick + 1)
  const before = measureStartTick + Math.floor((tick - measureStartTick) / step) * step
  const after = Math.min(before + step, measureEnd)
  return tick - before <= after - tick ? before : after
}

/** Rounds to whole grid values, never below one. */
export const snapDurationTicks = (durationTicks: number, grid: GridId): number => {
  const step = GRID_TICKS[grid]
  return Math.max(step, Math.round(durationTicks / step) * step)
}

/** Start of the grid cell containing the tick; cells restart at each measure. */
export const gridCellStart = (
  meters: readonly MeterChange[],
  tick: number,
  grid: GridSetting,
): number => {
  if (grid === 'none' || tick <= 0) return Math.max(0, Math.floor(tick))
  const step = GRID_TICKS[grid]
  const { measureStartTick } = positionAt(meters, tick)
  return measureStartTick + Math.floor((tick - measureStartTick) / step) * step
}

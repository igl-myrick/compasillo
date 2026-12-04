// Which grid lines fall in a tick range (UI_SPEC §6.3). Walks measures, never ticks,
// so a long piece zoomed out stays cheap.
import { MAX_TICK } from '@shared/constants'
import { GRID_TICKS, type GridId } from '../model/grid'
import { beatLengthsTicks, measureLengthTicks, positionAt } from '../model/time/meter'
import type { MeterChange } from '../model/types'

export type GridLine = {
  tick: number
  kind: 'downbeat' | 'beat' | 'subdivision'
  alpha: number
  /** 1-based, on downbeats only. */
  measure?: number
}

/** Subdivisions fade in from 6px apart and are fully shown from 12px. */
const subdivisionAlpha = (spacingPx: number): number =>
  Math.min(1, Math.max(0, (spacingPx - 6) / 6))

/** Lines in [from, to), sorted by tick. */
export const planGridLines = (
  meters: readonly MeterChange[],
  range: { from: number; to: number },
  grid: GridId,
  pxPerTick: number,
): GridLine[] => {
  const from = Math.max(0, range.from)
  const to = Math.min(range.to, MAX_TICK + 1)
  const lines: GridLine[] = []
  if (!(to > from) || meters.length === 0) return lines

  const step = GRID_TICKS[grid]
  const alpha = subdivisionAlpha(step * pxPerTick)
  const start = positionAt(meters, from)
  let tick = start.measureStartTick
  let measure = start.measure
  let seg = meters.findLastIndex((m) => m.tick <= tick)

  while (tick < to) {
    while (seg + 1 < meters.length && (meters[seg + 1]?.tick ?? Infinity) <= tick) seg++
    const meter = meters[seg]
    if (!meter) break
    // A meter change always starts a new measure, so it can cut one short.
    const end = Math.min(tick + measureLengthTicks(meter), meters[seg + 1]?.tick ?? Infinity)

    const beats = new Set<number>()
    let b = tick
    for (const len of beatLengthsTicks(meter)) {
      b += len
      if (b < end) beats.add(b)
    }

    const inMeasure: GridLine[] = [{ tick, kind: 'downbeat', alpha: 1, measure }]
    for (const t of beats) inMeasure.push({ tick: t, kind: 'beat', alpha: 1 })
    if (alpha > 0) {
      for (let t = tick + step; t < end; t += step) {
        if (!beats.has(t)) inMeasure.push({ tick: t, kind: 'subdivision', alpha })
      }
    }
    inMeasure.sort((x, y) => x.tick - y.tick)
    for (const line of inMeasure) if (line.tick >= from && line.tick < to) lines.push(line)

    tick = end
    measure++
  }
  return lines
}

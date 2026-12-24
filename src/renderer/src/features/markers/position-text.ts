// A tick as the user reads it: "measure 9", or "measure 5, beat 2½" mid-measure. The
// beat is the meter's own (a dotted quarter in 6/8).
import { inForce } from '../../model/time/changes'
import { beatLengthsTicks, positionAt } from '../../model/time/meter'
import type { MeterChange } from '../../model/types'

const FRACTIONS: ReadonlyArray<[number, number, string]> = [
  [1, 2, '½'],
  [1, 3, '⅓'],
  [2, 3, '⅔'],
  [1, 4, '¼'],
  [3, 4, '¾'],
]

export const positionText = (meters: readonly MeterChange[], tick: number): string => {
  const at = positionAt(meters, tick)
  const measure = `measure ${String(at.measure)}`
  if (at.beat === 1 && at.tickInBeat === 0) return measure
  const meter = inForce(meters, tick)
  const beatLength = meter ? (beatLengthsTicks(meter)[at.beat - 1] ?? 1) : 1
  if (at.tickInBeat === 0) return `${measure}, beat ${String(at.beat)}`
  const exact = FRACTIONS.find(([n, d]) => at.tickInBeat * d === beatLength * n)
  const beat = exact
    ? `${String(at.beat)}${exact[2]}`
    : (at.beat + at.tickInBeat / beatLength).toFixed(1)
  return `${measure}, beat ${beat}`
}

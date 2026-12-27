// Measure and beat math. Every function assumes `meters` is sorted with
// meters[0].tick === 0, as the schema guarantees. Measures within a segment are
// equal length, so positions come from division, never from walking measures.
import { PPQ } from '@shared/constants'
import type { Meter, MeterChange } from '../types'

export const unitTicks = (denominator: Meter['denominator']): number => (PPQ * 4) / denominator

export const measureLengthTicks = (meter: Meter): number =>
  meter.numerator * unitTicks(meter.denominator)

export const isCompound = (meter: Meter): boolean =>
  meter.groups === undefined &&
  meter.numerator > 3 &&
  meter.numerator % 3 === 0 &&
  (meter.denominator === 8 || meter.denominator === 16)

export const beatLengthsTicks = (meter: Meter): number[] => {
  const unit = unitTicks(meter.denominator)
  if (meter.groups) return meter.groups.map((g) => g * unit)
  if (isCompound(meter)) return Array.from({ length: meter.numerator / 3 }, () => unit * 3)
  return Array.from({ length: meter.numerator }, () => unit)
}

/** Index of the meter change in force at `tick` (the last one at or before it). */
const segmentIndex = (meters: readonly MeterChange[], tick: number): number => {
  let lo = 0
  let hi = meters.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if ((meters[mid]?.tick ?? Infinity) <= tick) lo = mid
    else hi = mid - 1
  }
  return lo
}

const at = (meters: readonly MeterChange[], i: number): MeterChange => {
  const m = meters[i]
  if (!m) throw new RangeError('No meter change at this index')
  return m
}

const segmentEnd = (meters: readonly MeterChange[], i: number): number =>
  meters[i + 1]?.tick ?? Infinity

export const nextMeasureStartAtOrAfter = (meters: readonly MeterChange[], tick: number): number => {
  if (tick <= 0) return 0
  const i = segmentIndex(meters, tick)
  const seg = at(meters, i)
  const len = measureLengthTicks(seg)
  const candidate = seg.tick + Math.ceil((tick - seg.tick) / len) * len
  // A meter change always starts a measure, so it caps a truncated last measure.
  return Math.min(candidate, segmentEnd(meters, i))
}

export const isMeasureStart = (meters: readonly MeterChange[], tick: number): boolean =>
  tick >= 0 && nextMeasureStartAtOrAfter(meters, tick) === tick

/** Measure starts in [fromTick, toTick). */
export const measureStartsInRange = (
  meters: readonly MeterChange[],
  fromTick: number,
  toTick: number,
): number[] => {
  const result: number[] = []
  for (let i = segmentIndex(meters, Math.max(0, fromTick)); i < meters.length; i++) {
    const seg = at(meters, i)
    if (seg.tick >= toTick) break
    const len = measureLengthTicks(seg)
    const end = Math.min(segmentEnd(meters, i), toTick)
    const first = seg.tick + Math.max(0, Math.ceil((fromTick - seg.tick) / len)) * len
    for (let t = first; t < end; t += len) result.push(t)
  }
  return result
}

export type MusicalPosition = {
  measure: number
  beat: number
  tickInBeat: number
  measureStartTick: number
}

/** 1-based measure and beat. */
export const positionAt = (meters: readonly MeterChange[], tick: number): MusicalPosition => {
  if (tick < 0) throw new RangeError(`Tick ${tick} is before the start of the piece`)
  const i = segmentIndex(meters, tick)
  let measuresBefore = 0
  for (let j = 0; j < i; j++) {
    const seg = at(meters, j)
    measuresBefore += Math.ceil((segmentEnd(meters, j) - seg.tick) / measureLengthTicks(seg))
  }
  const seg = at(meters, i)
  const len = measureLengthTicks(seg)
  const index = Math.floor((tick - seg.tick) / len)
  const measureStartTick = seg.tick + index * len
  let offset = tick - measureStartTick
  let beat = 1
  for (const beatLen of beatLengthsTicks(seg)) {
    if (offset < beatLen) break
    offset -= beatLen
    beat++
  }
  return { measure: measuresBefore + index + 1, beat, tickInBeat: offset, measureStartTick }
}

/** The start of a 1-based measure: the inverse of positionAt. */
export const tickOfMeasure = (meters: readonly MeterChange[], measure: number): number => {
  let left = Math.max(0, measure - 1)
  for (let i = 0; ; i++) {
    const seg = at(meters, i)
    const len = measureLengthTicks(seg)
    const measures = Math.ceil((segmentEnd(meters, i) - seg.tick) / len)
    if (left < measures) return seg.tick + left * len
    left -= measures
  }
}

/** Plain and dotted note values, whole down to sixteenth, in ticks. */
const NOTE_VALUE_TICKS = new Set([1920, 1440, 960, 720, 480, 360, 240, 120])

/**
 * Tempo expressed in the meter's beat (when every beat is the same plain or dotted
 * note value), otherwise in the denominator's note value (D6).
 */
export const tempoInBeatUnits = (
  bpm: number,
  meter: Meter,
): { unitTicks: number; perMinute: number } => {
  const beats = beatLengthsTicks(meter)
  const first = beats[0] ?? unitTicks(meter.denominator)
  const unit =
    beats.every((b) => b === first) && NOTE_VALUE_TICKS.has(first)
      ? first
      : unitTicks(meter.denominator)
  return { unitTicks: unit, perMinute: Math.round(((bpm * PPQ) / unit) * 100) / 100 }
}

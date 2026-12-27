// A MIDI file's tempos, meters and keys, made to fit what a project allows (§6).
import { LIMITS, MAX_TICK, METER_DENOMINATORS } from '@shared/constants'
import { TONICS } from '@shared/project-schema'
import { nextMeasureStartAtOrAfter } from '../model/time/meter'
import { roundBpm } from '../model/time/tempo'
import type { KeyChange, Meter, MeterChange, TempoChange } from '../model/types'
import type { Song } from './read-song'

const [MIN_BPM, MAX_BPM] = LIMITS.bpm
const [, MAX_NUMERATOR] = LIMITS.numerator
const [, MAX_GROUPS] = LIMITS.groupCount
/** What a file means when it doesn't say. */
const DEFAULT_BPM = 120
const MAX_RESCALE = 16

/** The later of two changes at one tick wins. Expects them sorted by tick. */
const lastAtEachTick = <T extends { tick: number }>(changes: readonly T[]): T[] =>
  changes.filter((c, i) => changes[i + 1]?.tick !== c.tick)

/** Multiply tempos and ticks by `factor`, and divide meter denominators by it. */
export type TempoRescale = { from: number; to: number; factor: number }

/**
 * How to rescale a piece whose main tempo is out of range, so it sounds the same.
 * The main tempo is the one in force for the most ticks. Null when it's in range.
 */
export const tempoRescale = (tempos: Song['tempos'], lastTick: number): TempoRescale | null => {
  const inForce = new Map<number, number>()
  const changes = lastAtEachTick([{ tick: 0, bpm: DEFAULT_BPM }, ...tempos])
  changes.forEach(({ tick, bpm }, i) => {
    const length = (changes[i + 1]?.tick ?? Math.max(tick, lastTick)) - tick
    const rounded = roundBpm(bpm)
    inForce.set(rounded, (inForce.get(rounded) ?? 0) + length)
  })
  let from = DEFAULT_BPM
  let longest = -1
  for (const [bpm, ticks] of inForce) {
    if (ticks > longest) [from, longest] = [bpm, ticks]
  }
  let factor = 1
  while (from * factor > MAX_BPM && factor > 1 / MAX_RESCALE) factor /= 2
  while (from * factor < MIN_BPM && factor < MAX_RESCALE) factor *= 2
  return factor === 1 ? null : { from, to: roundBpm(from * factor), factor }
}

/** `from` and `to` are quarter notes per minute. */
export type TempoClamp = { tick: number; from: number; to: number }

/** Takes ticks at 480 PPQ and tempos already rescaled. */
export const importTempos = (
  tempos: Song['tempos'],
): { changes: TempoChange[]; clamped: TempoClamp[] } => {
  const changes: TempoChange[] = []
  const clamped: TempoClamp[] = []
  for (const { tick, bpm } of lastAtEachTick([{ tick: 0, bpm: DEFAULT_BPM }, ...tempos])) {
    if (tick > MAX_TICK) break
    const from = roundBpm(bpm)
    const to = Math.min(MAX_BPM, Math.max(MIN_BPM, from))
    if (from !== to) clamped.push({ tick, from, to })
    if (changes.at(-1)?.bpm !== to) changes.push({ tick, bpm: to })
  }
  return { changes, clamped }
}

const isDenominator = (n: number): n is Meter['denominator'] =>
  (METER_DENOMINATORS as readonly number[]).includes(n)

/**
 * The allowed meter with the same measure length. When there's none, two or four
 * measures become one (3/32 becomes 3/16). Null when that doesn't help either.
 */
const allowedMeter = (numerator: number, denominator: number): Meter | null => {
  let n = numerator
  let d = denominator
  while (d < 2) [n, d] = [n * 2, d * 2]
  while (d > 16 && n % 2 === 0) [n, d] = [n / 2, d / 2]
  if (d > 16 * 4) return null
  // From here n is odd, so halving the denominator alone doubles the measure.
  while (d > 16) d /= 2
  if (!isDenominator(d)) return null
  if (n <= MAX_NUMERATOR) return { numerator: n, denominator: d }
  const count = Math.ceil(n / MAX_NUMERATOR)
  if (count > MAX_GROUPS) return null
  const groups = Array.from({ length: count }, (_, i) => Math.ceil((n - i) / count))
  return { numerator: n, denominator: d, groups }
}

const meterName = (m: { numerator: number; denominator: number }): string =>
  `${m.numerator}/${m.denominator}`

/** `from` is the file's own meter. `to` is null when it was left out. */
export type MeterConversion = { tick: number; from: string; to: string | null }

type Placed<T> = { change: T; moved: boolean }

/**
 * Adds a change that may only sit at a measure start. The later of two at one start
 * wins, and one that repeats the change before it is dropped. Returns whether it stayed.
 */
const place = <T extends { tick: number }>(
  placed: Placed<T>[],
  entry: Placed<T>,
  same: (a: T, b: T) => boolean,
): boolean => {
  if (placed.at(-1)?.change.tick === entry.change.tick) placed.pop()
  const before = placed.at(-1)
  if (before && same(before.change, entry.change)) return false
  placed.push(entry)
  return true
}

const countMoved = (placed: readonly Placed<unknown>[]): number =>
  placed.filter((p) => p.moved).length

const sameMeter = (a: Meter, b: Meter): boolean =>
  a.numerator === b.numerator && a.denominator === b.denominator

/** Takes ticks at 480 PPQ and the file's own meters, whose denominators `factor` divides. */
export const importMeters = (
  meters: Song['meters'],
  factor = 1,
): { changes: MeterChange[]; converted: MeterConversion[]; moved: number } => {
  const placed: Placed<MeterChange>[] = []
  const skipped: MeterConversion[] = []
  /** By tick, so a change that is replaced takes its entry with it. */
  const convertedAt = new Map<number, MeterConversion>()
  const start = { tick: 0, numerator: 4, denominator: 4 }
  // The default goes in first, so a meter at tick 0 that is left out never leaves the piece without one.
  for (const source of [start, ...meters]) {
    // midi-file gives a negative denominator for sizes far beyond any real meter.
    if (source.numerator < 1 || source.denominator < 1) continue
    if (source.tick > MAX_TICK) break
    const from = meterName(source)
    const meter = allowedMeter(source.numerator, source.denominator / factor)
    if (!meter) {
      skipped.push({ tick: source.tick, from, to: null })
      continue
    }
    const tick = nextMeasureStartAtOrAfter(
      placed.map((p) => p.change),
      source.tick,
    )
    if (tick > MAX_TICK) break
    convertedAt.delete(tick)
    const stayed = place(
      placed,
      { change: { tick, ...meter }, moved: tick !== source.tick },
      sameMeter,
    )
    const to = meterName(meter)
    if (stayed && to !== from) convertedAt.set(tick, { tick, from, to })
  }
  return {
    changes: placed.map((p) => p.change),
    converted: [...skipped, ...convertedAt.values()].sort((a, b) => a.tick - b.tick),
    moved: countMoved(placed),
  }
}

/** Takes ticks at 480 PPQ. */
export const importKeys = (
  keys: Song['keys'],
  meters: readonly MeterChange[],
): { changes: KeyChange[]; moved: number } => {
  const start = { tick: 0, accidentals: 0, mode: 'major' as const }
  const placed: Placed<KeyChange>[] = []
  for (const { tick, accidentals, mode } of lastAtEachTick([start, ...keys])) {
    const tonic = TONICS[mode][accidentals + 7]
    const measureStart = nextMeasureStartAtOrAfter(meters, tick)
    if (!tonic || measureStart > MAX_TICK) continue
    place(
      placed,
      { change: { tick: measureStart, tonic, mode }, moved: measureStart !== tick },
      (a, b) => a.tonic === b.tonic && a.mode === b.mode,
    )
  }
  return { changes: placed.map((p) => p.change), moved: countMoved(placed) }
}

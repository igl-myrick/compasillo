// Tick ↔ seconds across tempo changes. The model stays in ticks; seconds exist
// only at the edges (playback and display). Callers pass the tempo list, so
// nothing is cached here.
import { PPQ } from '@shared/constants'
import type { TempoChange } from '../types'

const secondsPerTick = (bpm: number): number => 60 / (bpm * PPQ)

const opening = (tempos: readonly TempoChange[]): TempoChange => {
  const first = tempos[0]
  if (!first) throw new RangeError('A tempo map needs at least one tempo change')
  return first
}

/** Seconds at the start of each tempo change. */
const segmentStarts = (tempos: readonly TempoChange[]): number[] => {
  const starts = [0]
  for (let i = 1; i < tempos.length; i++) {
    const prev = tempos[i - 1]
    const cur = tempos[i]
    if (!prev || !cur) break
    starts.push((starts[i - 1] ?? 0) + (cur.tick - prev.tick) * secondsPerTick(prev.bpm))
  }
  return starts
}

/** Index of the last element of `keys` that is ≤ value (0 if none). */
const lastAtOrBefore = (keys: readonly number[], value: number): number => {
  let lo = 0
  let hi = keys.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if ((keys[mid] ?? Infinity) <= value) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Negative ticks extrapolate at the opening tempo (the Showcase lead-in). */
export const tickToSeconds = (tempos: readonly TempoChange[], tick: number): number => {
  const first = opening(tempos)
  if (tick <= 0) return tick * secondsPerTick(first.bpm)
  const starts = segmentStarts(tempos)
  const i = lastAtOrBefore(
    tempos.map((t) => t.tick),
    tick,
  )
  const seg = tempos[i] ?? first
  return (starts[i] ?? 0) + (tick - seg.tick) * secondsPerTick(seg.bpm)
}

/** Returns a fractional tick. */
export const secondsToTick = (tempos: readonly TempoChange[], seconds: number): number => {
  const first = opening(tempos)
  if (seconds <= 0) return seconds / secondsPerTick(first.bpm)
  const starts = segmentStarts(tempos)
  const i = lastAtOrBefore(starts, seconds)
  const seg = tempos[i] ?? first
  return seg.tick + (seconds - (starts[i] ?? 0)) / secondsPerTick(seg.bpm)
}

export const microsPerQuarter = (bpm: number): number => Math.round(60_000_000 / bpm)

export const roundBpm = (bpm: number): number => Math.round(bpm * 100) / 100

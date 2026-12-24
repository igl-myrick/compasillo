// The tempo field (UI_SPEC §7.2) works in the displayed unit (D6): ♩. in 6/8, ♪ in
// 3+3+2/8. The model stores quarter notes per minute, so the draft is converted on
// the way in and its limits are stated in the unit the user sees.
import { LIMITS } from '@shared/constants'
import type { Meter } from '../../model/types'
import { displayTempo, tempoLimitsInUnit, toStoredBpm } from '../../render/music-text'

export type TempoDraftResult = { ok: true; bpm: number } | { ok: false; reason: string }

const NUMBER = /^(\d+\.?\d*|\.\d+)$/

const readNumber = (text: string): number | null => {
  const trimmed = text.trim()
  return NUMBER.test(trimmed) ? Number(trimmed) : null
}

/**
 * `current` is the stored tempo the field started from. The shown number is rounded, so
 * converting it back can miss the stored one (100 shows as 66.67 in 6/8, which gives
 * 100.01); a number still equal to the shown one keeps the stored tempo.
 */
export const parseTempoDraft = (text: string, meter: Meter, current?: number): TempoDraftResult => {
  const value = readNumber(text)
  if (value === null) return { ok: false, reason: 'Enter a number' }
  if (current !== undefined && value === displayTempo(current, meter).value) {
    return { ok: true, bpm: current }
  }
  const bpm = toStoredBpm(value, meter)
  const [low, high] = LIMITS.bpm
  if (bpm < low || bpm > high) {
    const limits = tempoLimitsInUnit(meter)
    return { ok: false, reason: `Between ${String(limits.low)} and ${String(limits.high)}` }
  }
  return { ok: true, bpm }
}

/** ▲▼ and the arrow keys: by `delta` in the displayed unit, kept inside the limits. */
export const stepTempo = (text: string, delta: number, meter: Meter): string => {
  const { low, high } = tempoLimitsInUnit(meter)
  const value = readNumber(text) ?? low
  const next = Math.min(high, Math.max(low, value + delta))
  return String(Math.round(next * 100) / 100)
}

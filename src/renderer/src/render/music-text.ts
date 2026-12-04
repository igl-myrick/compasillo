// Tempo, meter and key as the user reads them (D6, D27, UI_SPEC §7.4). Strings keep
// ♯ and ♭ for the canvas and tests; the chrome swaps them for vector glyphs through
// splitAccidentals.
import { LIMITS, PPQ } from '@shared/constants'
import { displayTonic } from '../model/keys'
import { tempoInBeatUnits } from '../model/time/meter'
import { roundBpm } from '../model/time/tempo'
import type { Key, Meter } from '../model/types'
import type { GlyphName } from './glyphs'

export type NoteValue = {
  glyph: 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth'
  dotted: boolean
}

const NOTE_VALUES: ReadonlyMap<number, NoteValue> = new Map([
  [1920, { glyph: 'whole', dotted: false }],
  [1440, { glyph: 'half', dotted: true }],
  [960, { glyph: 'half', dotted: false }],
  [720, { glyph: 'quarter', dotted: true }],
  [480, { glyph: 'quarter', dotted: false }],
  [360, { glyph: 'eighth', dotted: true }],
  [240, { glyph: 'eighth', dotted: false }],
  [120, { glyph: 'sixteenth', dotted: false }],
])

export const noteValueForTicks = (ticks: number): NoteValue => {
  const value = NOTE_VALUES.get(ticks)
  if (!value) throw new RangeError(`No note value is ${String(ticks)} ticks long`)
  return { ...value }
}

export const displayTempo = (bpm: number, meter: Meter): { unit: NoteValue; value: number } => {
  const { unitTicks, perMinute } = tempoInBeatUnits(bpm, meter)
  return { unit: noteValueForTicks(unitTicks), value: perMinute }
}

/**
 * Back to quarter notes per minute, rounded half up to 2 decimals. Works in whole
 * hundredths, so 6.67 in 6/8 is exactly 10.005 → 10.01, where a float multiply
 * lands on 10.00499… and rounds down.
 */
export const toStoredBpm = (value: number, meter: Meter): number => {
  const cents = Math.round(value * 100)
  return roundBpm(Math.round((cents * tempoInBeatUnits(120, meter).unitTicks) / PPQ) / 100)
}

// A tiny tolerance keeps an exact limit (10 in 4/4) from moving a step through
// floating-point error.
const ceil2 = (x: number): number => Math.ceil(x * 100 - 1e-9) / 100
const floor2 = (x: number): number => Math.floor(x * 100 + 1e-9) / 100

/**
 * The stored 10–400 limits in the display unit. Rounded inward, so typing either
 * limit is accepted: 6/8 shows 266.66, since 266.67 would store 400.01.
 */
export const tempoLimitsInUnit = (meter: Meter): { low: number; high: number } => {
  const unit = tempoInBeatUnits(120, meter).unitTicks
  const [low, high] = LIMITS.bpm
  return { low: ceil2((low * PPQ) / unit), high: floor2((high * PPQ) / unit) }
}

export const formatMeter = (meter: Meter): string =>
  `${meter.groups ? meter.groups.join('+') : String(meter.numerator)}/${String(meter.denominator)}`

export const formatKeyShort = (key: Key): string =>
  displayTonic(key.tonic) + (key.mode === 'minor' ? 'm' : '')

export const signatureLabel = (signature: number): string =>
  signature === 0 ? '–' : signature > 0 ? `${String(signature)}♯` : `${String(-signature)}♭`

const SIGNATURES = [0, 1, 2, 3, 4, 5, 6, -6, -5, -4, -3, -2, -1] as const
const MAJOR = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F'] as const
const MINOR = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'Eb', 'Bb', 'F', 'C', 'G', 'D'] as const

/** The 13 keys of UI_SPEC §7.4 per mode, around the circle of fifths. Same index = relative key. */
export const KEY_CHOICES: Record<
  'major' | 'minor',
  ReadonlyArray<{ tonic: string; signature: number }>
> = {
  major: MAJOR.map((tonic, i) => ({ tonic, signature: SIGNATURES[i] ?? 0 })),
  minor: MINOR.map((tonic, i) => ({ tonic, signature: SIGNATURES[i] ?? 0 })),
}

export type TextPart = { text: string } | { glyph: Extract<GlyphName, 'sharp' | 'flat'> }

/** 'F♯m' → F, sharp, m, so the chrome can draw accidentals as glyphs. */
export const splitAccidentals = (text: string): TextPart[] => {
  const parts: TextPart[] = []
  let run = ''
  for (const ch of text) {
    if (ch === '♯' || ch === '♭') {
      if (run) parts.push({ text: run })
      run = ''
      parts.push({ glyph: ch === '♯' ? 'sharp' : 'flat' })
    } else {
      run += ch
    }
  }
  if (run) parts.push({ text: run })
  return parts
}

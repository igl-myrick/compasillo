import { describe, expect, it } from 'vitest'
import { keySignature } from '../model/keys'
import type { Meter } from '../model/types'
import {
  KEY_CHOICES,
  displayTempo,
  formatKeyShort,
  formatMeter,
  noteValueForTicks,
  signatureLabel,
  splitAccidentals,
  tempoLimitsInUnit,
  toStoredBpm,
} from './music-text'

const m = (numerator: number, denominator: 2 | 4 | 8 | 16, groups?: number[]): Meter =>
  groups ? { numerator, denominator, groups } : { numerator, denominator }

const quarter = { glyph: 'quarter', dotted: false } as const
const dottedQuarter = { glyph: 'quarter', dotted: true } as const
const half = { glyph: 'half', dotted: false } as const
const eighth = { glyph: 'eighth', dotted: false } as const
const dottedEighth = { glyph: 'eighth', dotted: true } as const
const dottedHalf = { glyph: 'half', dotted: true } as const

describe('noteValueForTicks', () => {
  it('maps the plain and dotted values', () => {
    expect(noteValueForTicks(1920)).toEqual({ glyph: 'whole', dotted: false })
    expect(noteValueForTicks(1440)).toEqual(dottedHalf)
    expect(noteValueForTicks(960)).toEqual(half)
    expect(noteValueForTicks(720)).toEqual(dottedQuarter)
    expect(noteValueForTicks(480)).toEqual(quarter)
    expect(noteValueForTicks(360)).toEqual(dottedEighth)
    expect(noteValueForTicks(240)).toEqual(eighth)
    expect(noteValueForTicks(120)).toEqual({ glyph: 'sixteenth', dotted: false })
  })

  it('throws on anything else', () => {
    expect(() => noteValueForTicks(100)).toThrow(RangeError)
  })
})

describe('displayTempo', () => {
  it('follows D6', () => {
    expect(displayTempo(120, m(4, 4))).toEqual({ unit: quarter, value: 120 })
    expect(displayTempo(90, m(6, 8))).toEqual({ unit: dottedQuarter, value: 60 })
    expect(displayTempo(120, m(2, 2))).toEqual({ unit: half, value: 60 })
    expect(displayTempo(120, m(8, 8, [3, 3, 2]))).toEqual({ unit: eighth, value: 240 })
    expect(displayTempo(120, m(6, 16))).toEqual({ unit: dottedEighth, value: 160 })
    expect(displayTempo(120, m(6, 4, [3, 3]))).toEqual({ unit: dottedHalf, value: 40 })
    expect(displayTempo(120, m(10, 8, [5, 5]))).toEqual({ unit: eighth, value: 240 })
  })
})

describe('toStoredBpm', () => {
  it('converts back to quarter notes per minute', () => {
    expect(toStoredBpm(60, m(6, 8))).toBe(90)
    expect(toStoredBpm(60, m(2, 2))).toBe(120)
  })

  it('rounds the exact value half up, not a float approximation of it', () => {
    // 6.67 × 1.5 is exactly 10.005, which a float multiply lands just below.
    expect(toStoredBpm(6.67, m(6, 8))).toBe(10.01)
    expect(toStoredBpm(266.66, m(6, 8))).toBe(399.99)
  })
})

describe('tempoLimitsInUnit', () => {
  it('rounds the low limit up and the high limit down', () => {
    expect(tempoLimitsInUnit(m(6, 8))).toEqual({ low: 6.67, high: 266.66 })
    expect(tempoLimitsInUnit(m(4, 4))).toEqual({ low: 10, high: 400 })
  })

  it('gives limits that are themselves accepted', () => {
    const meters = [
      m(4, 4),
      m(12, 8),
      m(3, 4),
      m(9, 8),
      m(2, 4),
      m(6, 8),
      m(2, 2),
      m(5, 8),
      m(6, 4, [3, 3]),
      m(8, 8, [3, 3, 2]),
      m(6, 16),
    ]
    for (const meter of meters) {
      const { low, high } = tempoLimitsInUnit(meter)
      expect(toStoredBpm(low, meter)).toBeGreaterThanOrEqual(10)
      expect(toStoredBpm(high, meter)).toBeLessThanOrEqual(400)
    }
  })
})

describe('text', () => {
  it('formats meters', () => {
    expect(formatMeter(m(8, 8, [3, 3, 2]))).toBe('3+3+2/8')
    expect(formatMeter(m(4, 4))).toBe('4/4')
  })

  it('formats keys', () => {
    expect(formatKeyShort({ tonic: 'C#', mode: 'minor' })).toBe('C♯m')
    expect(formatKeyShort({ tonic: 'Eb', mode: 'major' })).toBe('E♭')
  })

  it('labels signatures', () => {
    expect(signatureLabel(0)).toBe('–')
    expect(signatureLabel(2)).toBe('2♯')
    expect(signatureLabel(-3)).toBe('3♭')
    expect(signatureLabel(-6)).toBe('6♭')
  })

  it('splits accidentals out for glyphs', () => {
    expect(splitAccidentals('F♯m')).toEqual([{ text: 'F' }, { glyph: 'sharp' }, { text: 'm' }])
    expect(splitAccidentals('E♭')).toEqual([{ text: 'E' }, { glyph: 'flat' }])
    expect(splitAccidentals('3+3/8')).toEqual([{ text: '3+3/8' }])
  })
})

describe('KEY_CHOICES', () => {
  const signatures = [0, 1, 2, 3, 4, 5, 6, -6, -5, -4, -3, -2, -1]

  it('lists the major keys around the circle of fifths', () => {
    expect(KEY_CHOICES.major.map((k) => k.tonic)).toEqual([
      'C',
      'G',
      'D',
      'A',
      'E',
      'B',
      'F#',
      'Gb',
      'Db',
      'Ab',
      'Eb',
      'Bb',
      'F',
    ])
    expect(KEY_CHOICES.major.map((k) => k.signature)).toEqual(signatures)
  })

  it('lists the minor keys around the circle of fifths', () => {
    expect(KEY_CHOICES.minor.map((k) => k.tonic)).toEqual([
      'A',
      'E',
      'B',
      'F#',
      'C#',
      'G#',
      'D#',
      'Eb',
      'Bb',
      'F',
      'C',
      'G',
      'D',
    ])
    expect(KEY_CHOICES.minor.map((k) => k.signature)).toEqual(signatures)
  })

  it('agrees with keySignature', () => {
    for (const mode of ['major', 'minor'] as const) {
      for (const { tonic, signature } of KEY_CHOICES[mode]) {
        expect(keySignature({ tonic, mode })).toBe(signature)
      }
    }
  })
})

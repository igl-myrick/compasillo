import { describe, expect, it } from 'vitest'
import { formatMeter } from '../../render/music-text'
import {
  COMMON_METERS,
  draftFromMeter,
  groupBackspace,
  groupDisplay,
  groupInput,
  groupTotal,
  parseMeterDraft,
  type MeterDraft,
} from './meter-input'

const group = (groupRaw: string, denominator: 2 | 4 | 8 | 16 = 8): MeterDraft => ({
  mode: 'group',
  numeratorText: '',
  groupRaw,
  denominator,
})
const number = (numeratorText: string, denominator: 2 | 4 | 8 | 16 = 8): MeterDraft => ({
  mode: 'number',
  numeratorText,
  groupRaw: '',
  denominator,
})
const type = (raw: string, text: string): string =>
  Array.from(text).reduce((r, ch) => groupInput(r, ch), raw)

describe('groupDisplay', () => {
  it('joins digits with plus signs until a separator is typed', () => {
    expect(groupDisplay('223')).toBe('2+2+3')
    expect(groupDisplay('12+11+10')).toBe('12+11+10')
    expect(groupDisplay('3 + 3 + 2')).toBe('3+3+2')
    expect(groupDisplay('+3++3+')).toBe('3+3')
    expect(groupDisplay('')).toBe('')
  })
})

describe('typing groups', () => {
  it('builds digit groups', () => {
    expect(type('', '223')).toBe('223')
  })

  it('turns spaces and plus signs into one separator', () => {
    expect(groupDisplay(type('', '12 + 11+ 10'))).toBe('12+11+10')
  })

  it('ignores anything else', () => {
    expect(groupInput('3', 'x')).toBe('3')
    expect(groupInput('3', '/')).toBe('3')
  })

  it('handles pasted text one character at a time', () => {
    expect(groupDisplay(type('', '3 + 3 + 2'))).toBe('3+3+2')
  })
})

describe('groupBackspace', () => {
  it('removes a digit, and its plus', () => {
    expect(groupBackspace('223')).toBe('22')
    expect(groupBackspace('12+11+10')).toBe('12+11+1')
    expect(groupBackspace('12+11+1')).toBe('12+11')
  })

  it('stays in explicit mode while a multi-digit group remains', () => {
    const raw = groupBackspace('12+1')
    expect(groupDisplay(raw)).toBe('12')
    expect(groupDisplay(groupInput(raw, '3'))).toBe('12+3')
  })

  it('does nothing on an empty field', () => {
    expect(groupBackspace('')).toBe('')
  })
})

describe('parseMeterDraft in group mode', () => {
  it('parses digit and explicit groups', () => {
    expect(parseMeterDraft(group('223'))).toEqual({
      ok: true,
      meter: { numerator: 7, denominator: 8, groups: [2, 2, 3] },
    })
    const explicit = parseMeterDraft(group('12+11+10'))
    expect(explicit.ok && explicit.meter.numerator).toBe(33)
  })

  it('refuses bad group counts and sizes', () => {
    expect(parseMeterDraft(group('7'))).toEqual({ ok: false, reason: 'At least 2 groups' })
    expect(parseMeterDraft(group(''))).toEqual({ ok: false, reason: 'At least 2 groups' })
    expect(parseMeterDraft(group('111111111'))).toEqual({ ok: false, reason: 'At most 8 groups' })
    expect(parseMeterDraft(group('32+1'))).toEqual({ ok: false, reason: 'Groups are 1–31' })
    expect(parseMeterDraft(group('0+3'))).toEqual({ ok: false, reason: 'Groups are 1–31' })
  })

  it('allows eight groups of 31', () => {
    const result = parseMeterDraft(group(Array(8).fill('31').join('+')))
    expect(result.ok && result.meter.numerator).toBe(248)
  })
})

describe('parseMeterDraft in number mode', () => {
  it('refuses empty and out-of-range numbers', () => {
    expect(parseMeterDraft(number(''))).toEqual({ ok: false, reason: 'Enter a number' })
    expect(parseMeterDraft(number('0'))).toEqual({ ok: false, reason: 'Use 1–31' })
    expect(parseMeterDraft(number('32'))).toEqual({ ok: false, reason: 'Use 1–31' })
    expect(parseMeterDraft(number('2.5'))).toEqual({ ok: false, reason: 'Use 1–31' })
  })

  it('has no groups key', () => {
    expect(parseMeterDraft(number('7'))).toEqual({
      ok: true,
      meter: { numerator: 7, denominator: 8 },
    })
  })
})

describe('drafts', () => {
  it('round-trips a grouped meter', () => {
    const meter = { numerator: 8, denominator: 8 as const, groups: [3, 3, 2] }
    const draft = draftFromMeter(meter)
    expect(draft.mode).toBe('group')
    expect(groupDisplay(draft.groupRaw)).toBe('3+3+2')
    expect(parseMeterDraft(draft)).toEqual({ ok: true, meter })
  })

  it('round-trips a plain meter', () => {
    const meter = { numerator: 6, denominator: 8 as const }
    const draft = draftFromMeter(meter)
    expect(draft.mode).toBe('number')
    expect(parseMeterDraft(draft)).toEqual({ ok: true, meter })
  })

  it('totals valid drafts only', () => {
    expect(groupTotal(group('223'))).toBe(7)
    expect(groupTotal(group('7'))).toBeNull()
  })
})

describe('COMMON_METERS', () => {
  it('is the maintainer’s list, row by row', () => {
    expect(COMMON_METERS.map(formatMeter)).toEqual([
      '4/4',
      '12/8',
      '3/4',
      '9/8',
      '2/4',
      '6/8',
      '2/2',
      '5/8',
    ])
  })
})

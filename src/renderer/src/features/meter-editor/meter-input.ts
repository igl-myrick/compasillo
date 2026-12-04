// The meter editor's input rules (UI_SPEC §7.3, D5). Editing happens only at the end
// of the group field, so every keystroke is an append or a backspace.
import { LIMITS } from '@shared/constants'
import type { Meter } from '../../model/types'

export type Denominator = Meter['denominator']

export type MeterDraft = {
  mode: 'number' | 'group'
  numeratorText: string
  /** What the user typed. The field shows groupDisplay(groupRaw). */
  groupRaw: string
  denominator: Denominator
}

const SEPARATOR = /[+\s]/

/** Digit mode until a + or space appears: then only explicit separators count. */
const isExplicit = (raw: string): boolean => SEPARATOR.test(raw)

const groupsOf = (raw: string): number[] =>
  isExplicit(raw)
    ? raw
        .split(/[+\s]+/)
        .filter((s) => s !== '')
        .map(Number)
    : Array.from(raw).map(Number)

export const groupDisplay = (raw: string): string => groupsOf(raw).join('+')

export const groupInput = (raw: string, typed: string): string => {
  if (/^\d$/.test(typed)) return raw + typed
  if (typed === '+' || typed === ' ') return raw.endsWith('+') ? raw : `${raw}+`
  return raw
}

export const groupBackspace = (raw: string): string => {
  if (!isExplicit(raw)) return raw.slice(0, -1)
  const shortened = raw.replace(/[+\s]+$/, '').slice(0, -1)
  const tidy = shortened.replace(/[+\s]+$/, '')
  // Keep one trailing separator if it's the only one, so '12+1' → '12' doesn't
  // fall back to digit mode and turn into 1+2.
  return isExplicit(tidy) || tidy === '' ? tidy : shortened.endsWith('+') ? shortened : tidy
}

export const draftFromMeter = (meter: Meter): MeterDraft =>
  meter.groups
    ? {
        mode: 'group',
        numeratorText: String(meter.numerator),
        groupRaw: meter.groups.join('+'),
        denominator: meter.denominator,
      }
    : {
        mode: 'number',
        numeratorText: String(meter.numerator),
        groupRaw: '',
        denominator: meter.denominator,
      }

export type ParseResult = { ok: true; meter: Meter } | { ok: false; reason: string }

export const parseMeterDraft = (d: MeterDraft): ParseResult => {
  const [minN, maxN] = LIMITS.numerator
  if (d.mode === 'number') {
    const text = d.numeratorText.trim()
    if (text === '') return { ok: false, reason: 'Enter a number' }
    const n = Number(text)
    if (!/^\d+$/.test(text) || n < minN || n > maxN) return { ok: false, reason: 'Use 1–31' }
    return { ok: true, meter: { numerator: n, denominator: d.denominator } }
  }
  const groups = groupsOf(d.groupRaw)
  const [minCount, maxCount] = LIMITS.groupCount
  const [minSize, maxSize] = LIMITS.groupSize
  if (groups.length < minCount) return { ok: false, reason: 'At least 2 groups' }
  if (groups.length > maxCount) return { ok: false, reason: 'At most 8 groups' }
  if (groups.some((g) => !Number.isInteger(g) || g < minSize || g > maxSize)) {
    return { ok: false, reason: 'Groups are 1–31' }
  }
  // 8 groups of at most 31 can't pass D5's 248 total, so it needs no message.
  const numerator = groups.reduce((a, b) => a + b, 0)
  return { ok: true, meter: { numerator, denominator: d.denominator, groups } }
}

export const groupTotal = (d: MeterDraft): number | null => {
  const result = parseMeterDraft(d)
  return result.ok ? result.meter.numerator : null
}

/** UI_SPEC §7.3, row by row with 2 per row. */
export const COMMON_METERS: readonly Meter[] = [
  { numerator: 4, denominator: 4 },
  { numerator: 12, denominator: 8 },
  { numerator: 3, denominator: 4 },
  { numerator: 9, denominator: 8 },
  { numerator: 2, denominator: 4 },
  { numerator: 6, denominator: 8 },
  { numerator: 2, denominator: 2 },
  { numerator: 5, denominator: 8 },
]

import { describe, expect, it } from 'vitest'
import type { Meter } from '../../model/types'
import { parseTempoDraft, stepTempo } from './tempo-draft'

const common: Meter = { numerator: 4, denominator: 4 }
const sixEight: Meter = { numerator: 6, denominator: 8 }

describe('parseTempoDraft', () => {
  it('reads the tempo in the displayed unit and stores quarter notes per minute', () => {
    expect(parseTempoDraft('88', common)).toEqual({ ok: true, bpm: 88 })
    // A dotted quarter is 1.5 quarters.
    expect(parseTempoDraft('60', sixEight)).toEqual({ ok: true, bpm: 90 })
    expect(parseTempoDraft(' 92.5 ', common)).toEqual({ ok: true, bpm: 92.5 })
  })

  it('keeps the stored tempo when the displayed number is unchanged', () => {
    // 100 shows as 66.67 in 6/8, which converts back to 100.01.
    expect(parseTempoDraft('66.67', sixEight, 100)).toEqual({ ok: true, bpm: 100 })
    expect(parseTempoDraft('60', sixEight, 100)).toEqual({ ok: true, bpm: 90 })
  })

  it('states the limits in the displayed unit', () => {
    expect(parseTempoDraft('5', common)).toEqual({ ok: false, reason: 'Between 10 and 400' })
    expect(parseTempoDraft('401', common)).toEqual({ ok: false, reason: 'Between 10 and 400' })
    // Rounded inward (tempoLimitsInUnit): 266.67 would store 400.01.
    expect(parseTempoDraft('300', sixEight)).toEqual({
      ok: false,
      reason: 'Between 6.67 and 266.66',
    })
  })

  it('asks for a number', () => {
    for (const text of ['abc', '', '8a', '1.2.3']) {
      expect(parseTempoDraft(text, common)).toEqual({ ok: false, reason: 'Enter a number' })
    }
  })
})

describe('stepTempo', () => {
  it('steps in the displayed unit, clamped to the limits', () => {
    expect(stepTempo('88', 10, common)).toBe('98')
    expect(stepTempo('88', -1, common)).toBe('87')
    expect(stepTempo('399', 10, common)).toBe('400')
    expect(stepTempo('12', -10, common)).toBe('10')
    expect(stepTempo('60', 1, sixEight)).toBe('61')
  })

  it('starts from the low limit when the field holds no number', () => {
    expect(stepTempo('abc', 1, common)).toBe('11')
  })
})

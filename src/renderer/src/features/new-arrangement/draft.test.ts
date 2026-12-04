import { describe, expect, it } from 'vitest'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Layout, Meter } from '../../model/types'
import { KEY_CHOICES, tempoLimitsInUnit } from '../../render/music-text'
import { COMMON_METERS } from '../meter-editor/meter-input'
import {
  QUICK_METERS,
  initialDraft,
  validateDraft,
  withMeter,
  withTempoText,
  type NewArrangementDraft,
} from './draft'

const m = (numerator: number, denominator: 2 | 4 | 8 | 16, groups?: number[]): Meter =>
  groups ? { numerator, denominator, groups } : { numerator, denominator }

const draft = (over: Partial<NewArrangementDraft>): NewArrangementDraft => ({
  ...initialDraft(),
  shownBpm: null,
  ...over,
})

const bpmOf = (d: NewArrangementDraft): number | string => {
  const r = validateDraft(d)
  return r.ok ? (r.options.bpm ?? NaN) : r.reason
}

describe('validateDraft', () => {
  it('accepts the defaults', () => {
    const r = validateDraft(initialDraft())
    expect(r).toEqual({
      ok: true,
      options: {
        title: 'Untitled',
        layout: 88,
        meter: { numerator: 4, denominator: 4 },
        key: { tonic: 'C', mode: 'major' },
        bpm: 120,
      },
    })
  })

  it('requires a title', () => {
    expect(validateDraft(draft({ title: '  ' }))).toEqual({ ok: false, reason: 'Title required' })
  })

  it('trims text and keeps composer and arranger only when given', () => {
    const r = validateDraft(draft({ title: ' Smoke ', composer: ' Bach ', arranger: ' ' }))
    expect(r.ok && r.options).toMatchObject({ title: 'Smoke', composer: 'Bach' })
    expect(r.ok && 'arranger' in r.options).toBe(false)
  })

  it('reads the tempo in the meter’s beat unit', () => {
    expect(bpmOf(draft({ meter: m(6, 8), tempoText: '60' }))).toBe(90)
    expect(bpmOf(draft({ meter: m(8, 8, [3, 3, 2]), tempoText: '240' }))).toBe(120)
    expect(bpmOf(draft({ meter: m(2, 2), tempoText: '60' }))).toBe(120)
  })

  it('refuses tempos outside the limits, in the display unit', () => {
    expect(bpmOf(draft({ meter: m(6, 8), tempoText: '300' }))).toBe('Tempo must be 6.67–266.66')
    expect(bpmOf(draft({ meter: m(6, 8), tempoText: '266.67' }))).toBe('Tempo must be 6.67–266.66')
    expect(bpmOf(draft({ meter: m(6, 8), tempoText: '266.66' }))).toBe(399.99)
    expect(bpmOf(draft({ meter: m(6, 8), tempoText: '6.67' }))).toBe(10.01)
  })

  it('refuses text that isn’t a tempo', () => {
    expect(bpmOf(draft({ tempoText: '120.555' }))).toBe('Use at most 2 decimals')
    expect(bpmOf(draft({ tempoText: 'abc' }))).toBe('Enter a tempo')
    expect(bpmOf(draft({ tempoText: '' }))).toBe('Enter a tempo')
  })
})

describe('withMeter', () => {
  it('converts the tempo so the speed doesn’t change', () => {
    expect(withMeter(initialDraft(), m(12, 8)).tempoText).toBe('80')
  })

  it('never creeps when switching back and forth', () => {
    const typed = withTempoText(initialDraft(), '100')
    const compound = withMeter(typed, m(6, 8))
    expect(compound.tempoText).toBe('66.67')
    expect(bpmOf(compound)).toBe(100)
    expect(withMeter(compound, m(4, 4)).tempoText).toBe('100')
  })

  it('keeps invalid text as typed', () => {
    const d = withMeter(withTempoText(initialDraft(), 'abc'), m(6, 8))
    expect(d.tempoText).toBe('abc')
    expect(d.shownBpm).toBeNull()
  })
})

describe('validated drafts always build a project', () => {
  it('holds for every quick and common meter, key, layout and tempo limit', () => {
    const meters = [...QUICK_METERS, ...COMMON_METERS, m(8, 8, [3, 3, 2]), m(6, 4, [3, 3])]
    const layouts: Layout[] = [61, 88, 128]
    for (const meter of meters) {
      const { low, high } = tempoLimitsInUnit(meter)
      for (const tempoText of [String(low), String(high)]) {
        for (const mode of ['major', 'minor'] as const) {
          for (const { tonic } of KEY_CHOICES[mode]) {
            for (const layout of layouts) {
              const r = validateDraft(draft({ meter, tempoText, layout, key: { tonic, mode } }))
              expect(r.ok, `${JSON.stringify(meter)} ${tempoText}`).toBe(true)
              if (r.ok) expect(() => createProject(r.options, sequentialIds('t'))).not.toThrow()
            }
          }
        }
      }
    }
  })
})

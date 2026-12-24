// The new-arrangement dialog's state and rules (UI_SPEC §5.1). Whatever validateDraft
// accepts, createProject builds without throwing.
import { LIMITS, DEFAULT_TITLE } from '@shared/constants'
import type { NewProjectOptions } from '../../model/factory'
import type { Key, Layout, Meter } from '../../model/types'
import { displayTempo, tempoLimitsInUnit, toStoredBpm } from '../../render/music-text'

export type NewArrangementDraft = {
  title: string
  composer: string
  arranger: string
  layout: Layout
  meter: Meter
  key: Key
  tempoText: string
  /**
   * The stored tempo the text was generated from, so switching meters back and forth
   * converts from it and never creeps. Typing clears it.
   */
  shownBpm: number | null
}

export const QUICK_METERS: readonly Meter[] = [
  { numerator: 4, denominator: 4 },
  { numerator: 3, denominator: 4 },
  { numerator: 12, denominator: 8 },
]

export const initialDraft = (): NewArrangementDraft => ({
  title: DEFAULT_TITLE,
  composer: '',
  arranger: '',
  layout: 88,
  meter: { numerator: 4, denominator: 4 },
  key: { tonic: 'C', mode: 'major' },
  tempoText: '120',
  shownBpm: 120,
})

type TempoParse = { ok: true; value: number } | { ok: false; reason: string }

const parseTempoText = (text: string): TempoParse => {
  const t = text.trim()
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return { ok: false, reason: 'Enter a tempo' }
  const decimals = t.split('.')[1] ?? ''
  if (decimals.length > 2) return { ok: false, reason: 'Use at most 2 decimals' }
  return { ok: true, value: Number(t) }
}

export const withTempoText = (d: NewArrangementDraft, text: string): NewArrangementDraft => ({
  ...d,
  tempoText: text,
  shownBpm: null,
})

export const withMeter = (d: NewArrangementDraft, meter: Meter): NewArrangementDraft => {
  const typed = parseTempoText(d.tempoText)
  const source = d.shownBpm ?? (typed.ok ? toStoredBpm(typed.value, d.meter) : null)
  if (source === null) return { ...d, meter }
  return {
    ...d,
    meter,
    tempoText: String(displayTempo(source, meter).value),
    shownBpm: source,
  }
}

export type DraftResult = { ok: true; options: NewProjectOptions } | { ok: false; reason: string }

export const validateDraft = (d: NewArrangementDraft): DraftResult => {
  const title = d.title.trim()
  if (title === '') return { ok: false, reason: 'Title required' }

  let bpm: number
  if (d.shownBpm !== null) {
    bpm = d.shownBpm
  } else {
    const typed = parseTempoText(d.tempoText)
    if (!typed.ok) return typed
    bpm = toStoredBpm(typed.value, d.meter)
  }
  const [min, max] = LIMITS.bpm
  if (bpm < min || bpm > max) {
    const { low, high } = tempoLimitsInUnit(d.meter)
    return { ok: false, reason: `Tempo must be ${String(low)}–${String(high)}` }
  }

  const options: NewProjectOptions = { title, layout: d.layout, meter: d.meter, key: d.key, bpm }
  const composer = d.composer.trim()
  const arranger = d.arranger.trim()
  if (composer) options.composer = composer
  if (arranger) options.arranger = arranger
  return { ok: true, options }
}

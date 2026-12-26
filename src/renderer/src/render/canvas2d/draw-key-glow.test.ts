import { describe, expect, it } from 'vitest'
import { LAYOUT_RANGES } from '@shared/constants'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note, Project } from '../../model/types'
import type { ShowcaseFrame } from '../renderer'
import { showcaseTimeline } from '../showcase-timeline'
import { createRecordingContext, type RecordedCall } from '../testing/recording-context'
import { buildTheme } from '../tokens'
import { layoutCanvas } from '../viewport'
import { drawShowcaseFrame } from './draw-showcase'

const theme = buildTheme()
const layout = layoutCanvas('falling', { width: 1920, height: 1080 }, LAYOUT_RANGES[88])
const note = (over: Partial<Note>): Note => ({
  id: 'a',
  pitch: 60,
  startTick: 0,
  durationTicks: 960,
  velocity: 80,
  hand: 'right',
  ...over,
})
const draw = (
  notes: Note[],
  tick: number,
  effect: Project['showcase']['effect'] = 'keyGlow',
): RecordedCall[] => {
  const base = createProject({}, sequentialIds('p'))
  const project: Project = {
    ...base,
    tracks: base.tracks.map((t) => ({ ...t, notes })),
    showcase: { ...base.showcase, effect },
  }
  const frame: ShowcaseFrame = {
    project,
    layout,
    theme,
    tick,
    timeline: showcaseTimeline(project),
  }
  const ctx = createRecordingContext()
  drawShowcaseFrame(ctx, frame)
  return ctx.calls
}
const glows = (calls: RecordedCall[]): number =>
  calls.filter((c) => c.op === 'createRadialGradient').length

describe('key glow', () => {
  it('is off without the effect', () => {
    expect(glows(draw([note({})], 100, 'none'))).toBe(0)
  })

  it('rises from each glowing key in its hand color', () => {
    const calls = draw([note({}), note({ id: 'b', pitch: 49, hand: 'left' })], 100)
    expect(glows(calls)).toBe(2)
    const colors = calls.filter((c) => c.op === 'addColorStop').map((c) => String(c.args[1]))
    for (const hand of ['left', 'right'] as const) {
      expect(colors.some((c) => c.startsWith(theme.colors[`hand.${hand}`]))).toBe(true)
    }
  })

  it('lingers after the note, then ends', () => {
    expect(glows(draw([note({})], 960 + 120))).toBe(1)
    expect(glows(draw([note({})], 960 + 241))).toBe(0)
    expect(glows(draw([note({ startTick: 10 })], 0))).toBe(0)
  })

  it('is one glow for a key struck again while the last one fades', () => {
    expect(glows(draw([note({}), note({ id: 'b', startTick: 960 })], 1000))).toBe(1)
  })

  it('is clipped to the note area, over the notes and under the keyboard', () => {
    const calls = draw([note({})], 100)
    const at = (op: string, from = 0) => calls.findIndex((c, i) => i >= from && c.op === op)
    const glow = at('createRadialGradient')
    expect(calls.findLastIndex((c) => c.op === 'roundRect')).toBeLessThan(glow)
    expect(at('clip')).toBeLessThan(glow)
    const keyboard = calls.findIndex(
      (c) => c.op === 'fillRect' && c.args[1] === layout.keyboard.y && c.args[0] === 0,
    )
    expect(keyboard).toBeGreaterThan(glow)
    const clipped = calls.slice(0, keyboard)
    const count = (op: string) => clipped.filter((c) => c.op === op).length
    // Everything saved is restored before the keyboard, the clip included.
    expect(count('save')).toBe(count('restore'))
  })
})

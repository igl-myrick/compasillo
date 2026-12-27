import { describe, expect, it } from 'vitest'
import { LAYOUT_RANGES } from '@shared/constants'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Project } from '../../model/types'
import type { ShowcaseFrame } from '../renderer'
import { showcaseTimeline } from '../showcase-timeline'
import { createRecordingContext } from '../testing/recording-context'
import { buildTheme } from '../tokens'
import { layoutCanvas } from '../viewport'
import { drawTitleCard, planTitleCard, type CardLine } from './draw-title-card'

const project = (over: Partial<Project> = {}): Project => ({
  ...createProject({ title: 'Greensleeves' }, sequentialIds('p')),
  ...over,
})
const full = project({ composer: 'Traditional', arranger: 'Sam Rivera' })
const HD = { width: 1920, height: 1080, areaHeight: 940 }
const SMALL = { width: 1280, height: 720, areaHeight: 597 }

const px = (font: string): number => Number(/([\d.]+)px/.exec(font)?.[1])
/** Every character is 0.6 of the font's size wide. */
const measure = (text: string, font: string): number => Array.from(text).length * 0.6 * px(font)

type TextLine = Extract<CardLine, { text: string }>
const isText = (line: CardLine): line is TextLine => 'text' in line
const textLines = (lines: CardLine[]): TextLine[] => lines.filter(isText)
const middle = (lines: CardLine[]): number => {
  const first = lines[0]
  const last = lines[lines.length - 1]
  return first && last ? (first.y + last.y) / 2 : NaN
}

describe('planTitleCard', () => {
  it('lists the title, a rule, the composer and the arranger, from the top down', () => {
    const lines = planTitleCard(full, HD, measure)
    expect(lines.map((l) => ('text' in l ? l.text : 'rule'))).toEqual([
      'Greensleeves',
      'rule',
      'Traditional',
      'arranged by Sam Rivera',
    ])
    expect([...lines].sort((a, b) => a.y - b.y)).toEqual(lines)
    expect(textLines(lines).map((l) => px(l.font))).toEqual([72, 28, 24])
    expect(lines[1]).toMatchObject({ rule: true, width: 44 })
    // About the middle of the space above the keyboard.
    expect(Math.abs(middle(lines) - HD.areaHeight / 2)).toBeLessThan(40)
  })

  it('scales with the window’s height', () => {
    const lines = planTitleCard(full, SMALL, measure)
    expect(textLines(lines).map((l) => px(l.font))).toEqual([48, 28 * (2 / 3), 16])
  })

  it('leaves no line or gap for missing fields', () => {
    for (const composer of [undefined, '   ']) {
      const p = project({ arranger: 'Sam Rivera' })
      if (composer !== undefined) p.composer = composer
      const lines = planTitleCard(p, HD, measure)
      expect(lines.map((l) => ('text' in l ? l.text : 'rule'))).toEqual([
        'Greensleeves',
        'rule',
        'arranged by Sam Rivera',
      ])
      const both = planTitleCard(full, HD, measure)
      const gap = (all: CardLine[], i: number): number => (all[i + 1]?.y ?? 0) - (all[i]?.y ?? 0)
      // The arranger follows the rule as closely as the composer would.
      expect(gap(lines, 1)).toBeLessThanOrEqual(gap(both, 1))
    }
  })

  it('has no rule under a title alone', () => {
    expect(planTitleCard(project(), HD, measure)).toHaveLength(1)
  })

  it('shrinks a long title onto one line, down to half size', () => {
    const lines = planTitleCard(
      project({ title: 'A title of some length, forty or so in all' }),
      HD,
      measure,
    )
    const [line] = textLines(lines)
    expect(lines).toHaveLength(1)
    expect(px(line?.font ?? '')).toBeLessThan(72)
    expect(px(line?.font ?? '')).toBeGreaterThanOrEqual(36)
    expect(measure(line?.text ?? '', line?.font ?? '')).toBeLessThanOrEqual(0.8 * HD.width)
  })

  const words = 'A rather long title for a piece '.repeat(7).slice(0, 200)
  it.each([
    ['with spaces', words],
    ['without spaces', 'x'.repeat(200)],
  ])('keeps a 200-character title %s on screen', (_, title) => {
    const long = project({ title, composer: 'c'.repeat(200), arranger: 'a'.repeat(200) })
    const lines = planTitleCard(long, SMALL, measure)
    const texts = textLines(lines)
    const titleLines = texts.slice(0, -2)
    expect(titleLines.length).toBeGreaterThan(1)
    expect(titleLines.length).toBeLessThanOrEqual(3)
    for (const l of texts) {
      expect(measure(l.text, l.font)).toBeLessThanOrEqual(0.8 * SMALL.width)
      expect(l.y - px(l.font)).toBeGreaterThan(0)
      expect(l.y + px(l.font) * 0.3).toBeLessThan(SMALL.areaHeight)
    }
    expect(texts.at(-1)?.text.startsWith('arranged by a')).toBe(true)
  })

  it('cuts what still doesn’t fit with an ellipsis', () => {
    const narrow = { width: 700, height: 720, areaHeight: 640 }
    for (const title of [words, 'x'.repeat(200)]) {
      const long = project({ title, composer: 'c'.repeat(200), arranger: 'a'.repeat(200) })
      const texts = textLines(planTitleCard(long, narrow, measure))
      expect(texts).toHaveLength(5)
      expect(texts.map((l) => l.text.endsWith('…'))).toEqual([false, false, true, true, true])
      for (const l of texts) expect(measure(l.text, l.font)).toBeLessThanOrEqual(560)
    }
  })

  it('wraps at word breaks', () => {
    const title =
      'Variations and Fugue on a Theme by an Unknown Composer of the Far and Frozen North'
    const texts = textLines(planTitleCard(project({ title }), SMALL, measure))
    expect(texts.length).toBeGreaterThan(1)
    expect(texts.map((l) => l.text).join(' ')).toBe(title)
  })
})

describe('drawTitleCard', () => {
  const frame = (): ShowcaseFrame => ({
    project: full,
    layout: layoutCanvas('falling', { width: 1920, height: 1080 }, LAYOUT_RANGES[88]),
    theme: buildTheme(),
    tick: 0,
    timeline: showcaseTimeline(full),
  })

  it('draws nothing at opacity 0', () => {
    const ctx = createRecordingContext()
    drawTitleCard(ctx, frame(), 0)
    expect(ctx.calls).toEqual([])
  })

  it('draws centered text and the accent rule at the given opacity', () => {
    const ctx = createRecordingContext()
    drawTitleCard(ctx, frame(), 0.4)
    const first = ctx.calls.findIndex((c) => c.op === 'fillText')
    expect(ctx.calls.slice(0, first)).toContainEqual({ op: 'set:globalAlpha', args: [0.4] })
    expect(ctx.calls[first]?.args.slice(0, 2)).toEqual(['Greensleeves', 960])
    const rule = ctx.calls.find((c) => c.op === 'fillRect')?.args as number[]
    expect([rule[0], rule[2], rule[3]]).toEqual([938, 44, 2])
    expect(ctx.globalAlpha).toBe(1)
  })
})

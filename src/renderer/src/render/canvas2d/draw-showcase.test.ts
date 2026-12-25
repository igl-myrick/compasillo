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

const { colors } = buildTheme()
const layout = layoutCanvas('falling', { width: 1040, height: 800 }, LAYOUT_RANGES[88])

const note = (over: Partial<Note>): Note => ({
  id: 'a',
  pitch: 60,
  startTick: 0,
  durationTicks: 480,
  velocity: 80,
  hand: 'right',
  ...over,
})
const withNotes = (notes: Note[]): Project => {
  const base = createProject({}, sequentialIds('p'))
  return { ...base, tracks: base.tracks.map((t) => ({ ...t, notes })) }
}
const frameAt = (project: Project, tick: number): ShowcaseFrame => ({
  project,
  layout,
  theme: buildTheme(),
  tick,
  timeline: showcaseTimeline(project),
})
const draw = (frame: ShowcaseFrame, ctx = createRecordingContext()): RecordedCall[] => {
  const before = ctx.calls.length
  drawShowcaseFrame(ctx, frame)
  return ctx.calls.slice(before)
}
/** Note bodies are the only rounded rects in a frame. */
const noteRects = (calls: RecordedCall[]): number[][] =>
  calls.filter((c) => c.op === 'roundRect').map((c) => c.args as number[])
/** The colors keys are filled in; notes use fill, not fillRect. */
const keyFills = (calls: RecordedCall[]): Set<unknown> => {
  const used = new Set<unknown>()
  let style: unknown
  for (const c of calls) {
    if (c.op === 'set:fillStyle') style = c.args[0]
    if (c.op === 'fillRect') used.add(style)
  }
  return used
}

describe('a Showcase frame', () => {
  it('is empty at the lead-in, with the first note just out of sight', () => {
    const project = withNotes([note({})])
    const { leadInTick } = showcaseTimeline(project)
    expect(noteRects(draw(frameAt(project, leadInTick)))).toEqual([])
    expect(noteRects(draw(frameAt(project, leadInTick + 1)))).toHaveLength(1)
  })

  it('a note reaches the keyboard as it starts, and lights its key in the hand color', () => {
    const project = withNotes([note({}), note({ id: 'b', pitch: 61, hand: 'left' })])
    const calls = draw(frameAt(project, 0))
    for (const [, y = 0, , height = 0] of noteRects(calls)) {
      expect(y + height).toBeCloseTo(layout.noteArea.height, 6)
    }
    const keys = keyFills(calls)
    expect(keys).toContain(colors['hand.right'])
    expect(keys).toContain(colors['hand.left.black'])
  })

  it('no key is lit before the first note or after the last', () => {
    const project = withNotes([note({})])
    for (const tick of [-10, 480, showcaseTimeline(project).endTick]) {
      expect(keyFills(draw(frameAt(project, tick)))).not.toContain(colors['hand.right'])
    }
  })

  it('has no text, playhead or measure numbers', () => {
    const calls = draw(frameAt(withNotes([note({})]), 100))
    expect(calls.filter((c) => c.op === 'fillText')).toEqual([])
  })

  it('depends only on the position, not on what was drawn before', () => {
    const project = withNotes([note({}), note({ id: 'b', startTick: 960, hand: 'left' })])
    const ctx = createRecordingContext()
    // As text: each frame has its own gradient objects.
    const recorded = (tick: number): string => JSON.stringify(draw(frameAt(project, tick), ctx))
    const first = recorded(200)
    expect(recorded(1000)).not.toBe(first)
    expect(recorded(200)).toBe(first)
  })
})

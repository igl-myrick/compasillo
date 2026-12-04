import { LAYOUT_RANGES } from '@shared/constants'
import { describe, expect, it } from 'vitest'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note, Project } from '../../model/types'
import { noteRect, type Orientation, type ViewParams } from '../../render/transform'
import { layoutCanvas, viewParams } from '../../render/viewport'
import {
  createGestureController,
  DRAG_THRESHOLD_PX,
  type GestureEnv,
  type PointerInput,
} from './gestures'

const note = (id: string, pitch: number, startTick: number, durationTicks = 480): Note => ({
  id,
  pitch,
  startTick,
  durationTicks,
  velocity: 80,
  hand: null,
})

const withNotes = (notes: Note[]): Project => {
  const p = createProject({}, sequentialIds('t'))
  const track = p.tracks[0]
  if (!track) throw new Error('no track')
  track.notes = notes
  return p
}

const setup = (orientation: Orientation, notes: Note[], selection: string[] = []) => {
  const layout = layoutCanvas(orientation, { width: 880, height: 600 }, LAYOUT_RANGES['88'])
  const view: ViewParams = viewParams(
    { orientation, pxPerTick: 0.1, scrollTick: 0, pitchScrollPx: 0 },
    layout,
  )
  const env: GestureEnv = {
    view,
    project: withNotes(notes),
    selection,
    grid: 'eighth',
    gridSetting: 'eighth',
  }
  const at = (tick: number, pitch: number, dur = 1): { x: number; y: number } => {
    const r = noteRect(view, { startTick: tick, durationTicks: dur, pitch })
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  return { view, env, at }
}

const ptr = (x: number, y: number, extra: Partial<PointerInput> = {}): PointerInput => ({
  x,
  y,
  shift: false,
  alt: false,
  button: 0,
  time: 0,
  ...extra,
})

describe.each<Orientation>(['falling', 'roll'])('gesture controller (%s)', (orientation) => {
  it('places a note filling the grid cell on double-click over empty space', () => {
    const { env, at } = setup(orientation, [])
    const pt = at(250, 60)
    expect(createGestureController().doubleClick(ptr(pt.x, pt.y), env)).toEqual({
      kind: 'place',
      tick: 240,
      pitch: 60,
      durationTicks: 240,
    })
  })

  it('selects a note on double-click over it', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0)])
    const pt = at(0, 60, 480)
    expect(createGestureController().doubleClick(ptr(pt.x, pt.y), env)).toEqual({
      kind: 'select',
      ids: ['a'],
      audition: ['a'],
    })
  })

  it('ignores points outside the note area or past the keys', () => {
    const { env, at, view } = setup(orientation, [])
    const c = createGestureController()
    const inside = at(250, 60)
    const none = { kind: 'none' }
    expect(c.doubleClick(ptr(-5, inside.y), env)).toEqual(none)
    expect(c.doubleClick(ptr(inside.x, -5), env)).toEqual(none)
    expect(c.doubleClick(ptr(view.viewport.width, inside.y), env)).toEqual(none)
    expect(c.doubleClick(ptr(inside.x, view.viewport.height), env)).toEqual(none)
    expect(c.down(ptr(-5, inside.y), env)).toEqual(none)
    expect(c.hover(ptr(-5, inside.y), env)).toBeNull()
    // Past the highest key.
    const top = at(250, 108)
    const beyond =
      orientation === 'roll' ? ptr(top.x, top.y - 20) : ptr(view.viewport.width + 5, top.y)
    expect(c.doubleClick(beyond, env)).toEqual(none)
  })

  it('sets the insertion point on a click, not a drag', () => {
    const { env, at } = setup(orientation, [])
    const c = createGestureController()
    const pt = at(250, 62)
    expect(c.down(ptr(pt.x, pt.y), env)).toEqual({ kind: 'none' })
    expect(c.up(ptr(pt.x + 2, pt.y), env)).toEqual({ kind: 'insertion', tick: 240, pitch: 62 })
  })

  it('box-selects on a drag past the threshold', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0), note('b', 80, 5000)])
    const c = createGestureController()
    const start = at(2000, 40)
    const end = at(100, 61)
    c.down(ptr(start.x, start.y), env)
    const mid = c.move(ptr(end.x, end.y), env)
    expect(mid).toMatchObject({ kind: 'box', done: false, additive: false, ids: ['a'] })
    const last = c.up(ptr(end.x, end.y), env)
    expect(last).toMatchObject({ kind: 'box', done: true, additive: false, ids: ['a'] })
    expect(DRAG_THRESHOLD_PX).toBe(4)
  })

  it('marks a shift box-select additive', () => {
    const { env, at } = setup(orientation, [])
    const c = createGestureController()
    const a = at(2000, 40)
    const b = at(100, 61)
    c.down(ptr(a.x, a.y, { shift: true }), env)
    expect(c.move(ptr(b.x, b.y), env)).toMatchObject({ kind: 'box', additive: true })
  })

  it('selects an unselected note on down and auditions it', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0)], ['z'])
    const pt = at(0, 60, 480)
    expect(createGestureController().down(ptr(pt.x, pt.y), env)).toEqual({
      kind: 'select',
      ids: ['a'],
      audition: ['a'],
    })
  })

  it('keeps the selection on down over a selected note, then narrows on a click', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0), note('b', 62, 0)], ['a', 'b'])
    const c = createGestureController()
    const pt = at(0, 60, 480)
    expect(c.down(ptr(pt.x, pt.y), env)).toEqual({ kind: 'none' })
    expect(c.up(ptr(pt.x, pt.y), env)).toEqual({ kind: 'select', ids: ['a'], audition: [] })
  })

  it('keeps the multi-selection when the press turns into a drag', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0), note('b', 62, 0)], ['a', 'b'])
    const c = createGestureController()
    const pt = at(0, 60, 480)
    c.down(ptr(pt.x, pt.y), env)
    expect(c.move(ptr(pt.x + 10, pt.y), env)).toEqual({ kind: 'none' })
    expect(c.up(ptr(pt.x + 10, pt.y), env)).toEqual({ kind: 'none' })
  })

  it('still narrows when the press moves only 2px', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0), note('b', 62, 0)], ['a', 'b'])
    const c = createGestureController()
    const pt = at(0, 60, 480)
    c.down(ptr(pt.x, pt.y), env)
    c.move(ptr(pt.x + 2, pt.y), env)
    expect(c.up(ptr(pt.x + 2, pt.y), env)).toEqual({ kind: 'select', ids: ['a'], audition: [] })
  })

  it('treats a 3px move on empty space as a click', () => {
    const { env, at } = setup(orientation, [])
    const c = createGestureController()
    const pt = at(250, 62)
    c.down(ptr(pt.x, pt.y), env)
    expect(c.move(ptr(pt.x + 3, pt.y), env)).toEqual({ kind: 'none' })
    expect(c.up(ptr(pt.x + 3, pt.y), env)).toEqual({ kind: 'insertion', tick: 240, pitch: 62 })
  })

  it('toggles with shift: adds and auditions, removes silently', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0), note('b', 62, 0)], ['a'])
    const c = createGestureController()
    const b = at(0, 62, 480)
    expect(c.down(ptr(b.x, b.y, { shift: true }), env)).toEqual({
      kind: 'select',
      ids: ['a', 'b'],
      audition: ['b'],
    })
    const a = at(0, 60, 480)
    expect(c.down(ptr(a.x, a.y, { shift: true }), env)).toEqual({
      kind: 'select',
      ids: [],
      audition: [],
    })
  })

  it('only the primary button starts gestures', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0)])
    const pt = at(0, 60, 480)
    expect(createGestureController().down(ptr(pt.x, pt.y, { button: 2 }), env)).toEqual({
      kind: 'none',
    })
  })

  it('hover reports the note under the pointer', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0)])
    const pt = at(0, 60, 480)
    expect(createGestureController().hover(ptr(pt.x, pt.y), env)).toBe('a')
  })
})

import { LAYOUT_RANGES } from '@shared/constants'
import { describe, expect, it } from 'vitest'
import { moveNotes } from '../../model/commands/notes'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note, Project } from '../../model/types'
import { labelRect, tabRect } from '../../render/markers'
import { musicAt, noteRect, type Orientation, type ViewParams } from '../../render/transform'
import { layoutCanvas, viewParams } from '../../render/viewport'
import { tryEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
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
    newNoteTicks: 240,
    labelWidth: () => 60,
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
  mod: false,
  alt: false,
  button: 0,
  time: 0,
  ...extra,
})

describe.each<Orientation>(['falling', 'roll'])('gesture controller (%s)', (orientation) => {
  it('places a note filling the grid cell on double-click over empty space', () => {
    const { env, at } = setup(orientation, [])
    // Past measure 1's change label.
    const pt = at(1210, 60)
    expect(createGestureController().doubleClick(ptr(pt.x, pt.y), env)).toEqual({
      kind: 'place',
      tick: 1200,
      pitch: 60,
      durationTicks: 240,
      otherHand: false,
    })
  })

  it('Alt on the double-click places with the other hand', () => {
    const { env, at } = setup(orientation, [])
    const pt = at(1210, 60)
    const gestures = createGestureController()
    expect(gestures.doubleClick(ptr(pt.x, pt.y, { alt: true }), env)).toMatchObject({
      kind: 'place',
      otherHand: true,
    })
    expect(gestures.doubleClick(ptr(pt.x, pt.y), env)).toMatchObject({
      kind: 'place',
      otherHand: false,
    })
  })

  it('places a note at the new-note length', () => {
    const { env, at } = setup(orientation, [])
    const pt = at(1210, 60)
    expect(
      createGestureController().doubleClick(ptr(pt.x, pt.y), { ...env, newNoteTicks: 720 }),
    ).toMatchObject({ kind: 'place', durationTicks: 720 })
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

  it('keeps a box where it started in the music when the view scrolls', () => {
    const { env, at } = setup(orientation, [note('a', 60, 1000), note('b', 60, 6000)])
    const c = createGestureController()
    const start = at(500, 58)
    c.down(ptr(start.x, start.y), env)
    c.move(ptr(start.x + 20, start.y - 20), env)
    const scrolled = { ...env, view: { ...env.view, scrollTick: 5000 } }
    const end = at(2000, 62)
    // The pointer is now over tick 7000, with the start and note a scrolled out of view.
    expect(c.move(ptr(end.x, end.y), scrolled)).toMatchObject({ kind: 'box', ids: ['a', 'b'] })
    expect(c.up(ptr(end.x, end.y), scrolled)).toMatchObject({ done: true, ids: ['a', 'b'] })
  })

  it('a press that doesn’t move puts the insertion where it landed, even after a scroll', () => {
    const { env, at } = setup(orientation, [])
    const c = createGestureController()
    const pt = at(1210, 60)
    c.down(ptr(pt.x, pt.y), env)
    const scrolled = { ...env, view: { ...env.view, scrollTick: 5000 } }
    expect(c.up(ptr(pt.x, pt.y), scrolled)).toEqual({ kind: 'insertion', tick: 1200, pitch: 60 })
  })

  it.each(['shift', 'mod'] as const)('marks a box-select with %s additive', (key) => {
    const { env, at } = setup(orientation, [])
    const c = createGestureController()
    const a = at(2000, 40)
    const b = at(100, 61)
    c.down(ptr(a.x, a.y, { [key]: true }), env)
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

  it('moves the whole multi-selection when the press turns into a drag', () => {
    const { env, at } = setup(orientation, [note('a', 60, 0), note('b', 62, 0)], ['a', 'b'])
    const c = createGestureController()
    const pt = at(100, 60)
    c.down(ptr(pt.x, pt.y), env)
    const to = at(100 + 480, 60)
    expect(c.move(ptr(to.x, to.y), env)).toMatchObject({
      kind: 'drag',
      op: 'move',
      ids: ['a', 'b'],
      done: false,
    })
    expect(c.up(ptr(to.x, to.y), env)).toMatchObject({ kind: 'drag', op: 'move', done: true })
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
    expect(createGestureController().hover(ptr(pt.x, pt.y), env)).toEqual({ kind: 'note', id: 'a' })
  })

  describe('Ctrl-click and Shift-click', () => {
    // a and c are the corners; b is inside their box, d is past it and e is off its pitches.
    const notes = [
      note('a', 50, 0),
      note('b', 52, 960),
      note('c', 54, 1920),
      note('d', 52, 2400),
      note('e', 60, 960),
    ]
    const start: Record<string, [number, number]> = {
      a: [0, 50],
      b: [960, 52],
      c: [1920, 54],
      d: [2400, 52],
      e: [960, 60],
    }
    /** Clicks notes by ID, keeping the selection the way the app does. */
    const clicker = (selection: string[] = [], all = notes) => {
      const { env, at } = setup(orientation, all, selection)
      const c = createGestureController()
      let current: readonly string[] = selection
      let heard: readonly string[] = []
      const click = (id: string, keys: Partial<PointerInput> = {}): readonly string[] => {
        const [tick, pitch] = start[id] ?? [0, 50]
        const pt = at(tick, pitch, 480)
        heard = []
        for (const step of ['down', 'up'] as const) {
          const intent = c[step](ptr(pt.x, pt.y, keys), { ...env, selection: current })
          if (intent.kind === 'select') {
            current = intent.ids
            heard = [...heard, ...intent.audition]
          }
        }
        return [...current].sort()
      }
      const select = (ids: string[]): void => {
        current = ids
      }
      return { env, at, c, click, select, heard: () => heard }
    }
    const shift = { shift: true }
    const mod = { mod: true }

    it('Ctrl-click adds a note and plays it, then removes it silently', () => {
      const t = clicker()
      t.click('a')
      expect(t.click('c', mod)).toEqual(['a', 'c'])
      expect(t.heard()).toEqual(['c'])
      expect(t.click('a', mod)).toEqual(['c'])
      expect(t.heard()).toEqual([])
    })

    it('Ctrl-click waits for the release, since the press may start a copy', () => {
      const { env, at, c } = clicker(['a'])
      const pt = at(1920, 54, 480)
      expect(c.down(ptr(pt.x, pt.y, mod), env)).toEqual({ kind: 'none' })
      expect(c.up(ptr(pt.x, pt.y, mod), env)).toEqual({
        kind: 'select',
        ids: ['a', 'c'],
        audition: ['c'],
      })
    })

    it('Shift-click selects the box from the last note clicked, in either direction', () => {
      const t = clicker()
      t.click('a')
      expect(t.click('c', shift)).toEqual(['a', 'b', 'c'])
      expect(t.heard()).toEqual(['c'])
      t.click('c')
      expect(t.click('a', shift)).toEqual(['a', 'b', 'c'])
    })

    it('Shift-clicking again measures from the same note and replaces the selection', () => {
      const t = clicker()
      t.click('a')
      t.click('d', shift)
      expect(t.click('b', shift)).toEqual(['a', 'b'])
      expect(t.click('e', shift)).toEqual(['a', 'b', 'e'])
    })

    it('leaves out a note that only meets the box edge', () => {
      // The box starts at 960, where f ends.
      const t = clicker([], [...notes, note('f', 53, 480)])
      t.click('b')
      expect(t.click('c', shift)).toEqual(['b', 'c'])
    })

    it('Ctrl-click moves the starting note', () => {
      const t = clicker()
      t.click('d')
      t.click('a', mod)
      expect(t.click('b', shift)).toEqual(['a', 'b'])
    })

    it('Ctrl+Shift-click adds the box to the selection', () => {
      const t = clicker()
      t.click('e')
      t.click('a', mod)
      expect(t.click('c', { ...shift, ...mod })).toEqual(['a', 'b', 'c', 'e'])
    })

    it('with no starting note, Shift-click just selects the note', () => {
      expect(clicker().click('c', shift)).toEqual(['c'])
      // The last note clicked no longer counts once it isn't selected.
      const t = clicker()
      t.click('a')
      t.select(['d', 'e'])
      expect(t.click('c', shift)).toEqual(['c'])
    })

    it('starts from the only selected note when none was clicked, such as one just placed', () => {
      expect(clicker(['a']).click('c', shift)).toEqual(['a', 'b', 'c'])
    })

    it.each([shift, mod])('does nothing on empty space with %o', (keys) => {
      const { env, at, c } = clicker(['a'])
      const pt = at(3000, 45)
      // A plain click here does set the insertion point.
      c.down(ptr(pt.x, pt.y), env)
      expect(c.up(ptr(pt.x, pt.y), env)).toMatchObject({ kind: 'insertion' })
      expect(c.down(ptr(pt.x, pt.y, keys), env)).toEqual({ kind: 'none' })
      expect(c.up(ptr(pt.x, pt.y, keys), env)).toEqual({ kind: 'none' })
      // Two quick clicks are a double-click to the browser: still nothing.
      expect(c.doubleClick(ptr(pt.x, pt.y, keys), env)).toEqual({ kind: 'none' })
    })

    it.each([shift, mod])('two quick clicks on a note with %o keep the selection', (keys) => {
      const { env, at, c } = clicker(['a', 'c'])
      const pt = at(0, 50, 480)
      expect(c.doubleClick(ptr(pt.x, pt.y, keys), env)).toEqual({ kind: 'none' })
    })
  })

  describe('Ctrl+drag to copy', () => {
    const mod = { mod: true }

    it('copies the whole selection from a selected note, snapped', () => {
      const { env, at } = setup(
        orientation,
        [note('a', 60, 240, 240), note('b', 62, 0)],
        ['a', 'b'],
      )
      const c = createGestureController()
      const from = at(300, 60)
      const to = at(300 + 456, 61)
      expect(c.down(ptr(from.x, from.y, mod), env)).toEqual({ kind: 'none' })
      const intent = {
        kind: 'drag',
        op: 'copy',
        ids: ['a', 'b'],
        deltaTick: 480,
        deltaPitch: 1,
      }
      expect(c.move(ptr(to.x, to.y, mod), env)).toEqual({ ...intent, done: false })
      // Letting go of Ctrl first doesn't turn the copy into a move.
      expect(c.up(ptr(to.x, to.y), env)).toEqual({ ...intent, done: true })
    })

    it('copies only the grabbed note when it is not selected', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240), note('b', 62, 0)], ['b'])
      const c = createGestureController()
      const from = at(300, 60)
      const to = at(300 + 480, 60)
      expect(c.down(ptr(from.x, from.y, mod), env)).toEqual({ kind: 'none' })
      expect(c.move(ptr(to.x, to.y, mod), env)).toMatchObject({ op: 'copy', ids: ['a'] })
    })

    it('Alt flips snap for the copy', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const c = createGestureController()
      const from = at(300, 60)
      const to = at(300 + 456, 60)
      c.down(ptr(from.x, from.y, { ...mod, alt: true }), env)
      expect(c.move(ptr(to.x, to.y, mod), env)).toMatchObject({ op: 'copy', deltaTick: 456 })
    })

    it('copies from the end edge too, instead of resizing', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const c = createGestureController()
      // Just inside the end: a resize without the key.
      const from = at(470, 60)
      const to = at(470 + 480, 60)
      c.down(ptr(from.x, from.y, mod), env)
      expect(c.move(ptr(to.x, to.y, mod), env)).toMatchObject({ op: 'copy', deltaTick: 480 })
    })
  })

  describe('markers', () => {
    const tabCenter = (view: ViewParams, tick: number) => {
      const r = tabRect(view, tick)
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }

    it('goes to a tab on press, and reports it on hover', () => {
      const { env, view } = setup(orientation, [])
      const c = tabCenter(view, 1920)
      const target = { kind: 'tab', measure: 2, tick: 1920 }
      expect(createGestureController().down(ptr(c.x, c.y), env)).toEqual({ kind: 'marker', target })
      expect(createGestureController().hover(ptr(c.x, c.y), env)).toEqual({
        kind: 'marker',
        target,
      })
    })

    it('places no note on a double-click on a tab', () => {
      const { env, view } = setup(orientation, [])
      const c = tabCenter(view, 1920)
      expect(createGestureController().doubleClick(ptr(c.x, c.y), env)).toEqual({ kind: 'none' })
    })

    it('places no note on a double-click on a change label', () => {
      const { env, view } = setup(orientation, [])
      const project = withNotes([])
      project.keyChanges.push({ tick: 1920, tonic: 'G', mode: 'major' })
      const box = labelRect(view, 1920, 60)
      expect(
        createGestureController().doubleClick(ptr(box.x + box.width / 2, box.y + box.height / 2), {
          ...env,
          project,
        }),
      ).toEqual({ kind: 'none' })
    })

    it('lets a tab win over a note under it', () => {
      const { env, view } = setup(orientation, [])
      const c = tabCenter(view, 1920)
      const pitch = musicAt(view, c.x, c.y).pitch ?? 21
      const e = { ...env, project: withNotes([note('a', pitch, 1800, 480)]) }
      expect(createGestureController().down(ptr(c.x, c.y), e)).toMatchObject({ kind: 'marker' })
    })

    it('lets a note win over a label it crosses', () => {
      const { env, view } = setup(orientation, [])
      const project = withNotes([])
      project.keyChanges.push({ tick: 1920, tonic: 'G', mode: 'major' })
      const box = labelRect(view, 1920, 60)
      const mid = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      const pitch = musicAt(view, mid.x, mid.y).pitch ?? 60
      const bare = { ...env, project }
      expect(createGestureController().down(ptr(mid.x, mid.y), bare)).toEqual({
        kind: 'marker',
        target: { kind: 'label', measure: 2, tick: 1920 },
      })
      const crossed = structuredClone(project)
      crossed.tracks[0]?.notes.push(note('a', pitch, 1800, 480))
      expect(
        createGestureController().down(ptr(mid.x, mid.y), { ...env, project: crossed }),
      ).toEqual({
        kind: 'select',
        ids: ['a'],
        audition: ['a'],
      })
    })
  })

  describe('move and resize drags', () => {
    it('moves a selected eighth with snap, and by the raw delta with Alt', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const from = at(300, 60)
      const to = at(300 + 456, 60)
      const snapped = createGestureController()
      expect(snapped.down(ptr(from.x, from.y), env)).toEqual({ kind: 'none' })
      expect(snapped.move(ptr(to.x, to.y), env)).toEqual({
        kind: 'drag',
        op: 'move',
        ids: ['a'],
        deltaTick: 480,
        deltaPitch: 0,
        done: false,
      })
      expect(snapped.up(ptr(to.x, to.y), env)).toMatchObject({ deltaTick: 480, done: true })
      const free = createGestureController()
      free.down(ptr(from.x, from.y, { alt: true }), env)
      expect(free.move(ptr(to.x, to.y), env)).toMatchObject({ deltaTick: 456 })
    })

    it('with Alt on a snap-off grid, snaps to the grid instead', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const off = { ...env, gridSetting: 'none' as const }
      const from = at(300, 60)
      const to = at(300 + 456, 60)
      const c = createGestureController()
      c.down(ptr(from.x, from.y, { alt: true }), off)
      expect(c.move(ptr(to.x, to.y), off)).toMatchObject({ deltaTick: 480 })
    })

    it('reports one key up as deltaPitch 1', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const from = at(300, 60)
      const to = at(300, 61)
      const c = createGestureController()
      c.down(ptr(from.x, from.y), env)
      expect(c.move(ptr(to.x, to.y), env)).toMatchObject({ deltaPitch: 1, deltaTick: 0 })
    })

    it('moves an unselected note alone after its down selected it', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['z'])
      const from = at(300, 60)
      const to = at(300 + 480, 60)
      const c = createGestureController()
      expect(c.down(ptr(from.x, from.y), env)).toMatchObject({ kind: 'select', ids: ['a'] })
      expect(c.move(ptr(to.x, to.y), env)).toMatchObject({ op: 'move', ids: ['a'] })
    })

    it('does not start a move on a shift-down', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], [])
      const from = at(300, 60)
      const to = at(300 + 480, 60)
      const c = createGestureController()
      c.down(ptr(from.x, from.y, { shift: true }), env)
      expect(c.move(ptr(to.x, to.y), env)).toEqual({ kind: 'none' })
    })

    it('does not report a drag below the threshold', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const from = at(300, 60)
      const c = createGestureController()
      c.down(ptr(from.x, from.y), env)
      expect(c.move(ptr(from.x + 2, from.y), env)).toEqual({ kind: 'none' })
    })

    it('resizes a selected note to the snapped end, never below one grid value', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const grab = at(482, 60)
      const c = createGestureController()
      expect(c.down(ptr(grab.x, grab.y), env)).toEqual({ kind: 'none' })
      const to = at(482 + 384, 60)
      expect(c.move(ptr(to.x, to.y), env)).toEqual({
        kind: 'drag',
        op: 'resize',
        ids: ['a'],
        grabbedId: 'a',
        deltaTick: 480,
        done: false,
      })
      // Dragged far back: the length stops at one eighth, so the end moves by -0 from 480
      // only when the start sits one grid value before it.
      const back = at(0, 60)
      expect(c.move(ptr(back.x, back.y), env)).toMatchObject({ deltaTick: 0 })
      expect(c.up(ptr(back.x, back.y), env)).toMatchObject({ op: 'resize', done: true })
    })

    it('resizes freely with Alt, down to one tick', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const grab = at(482, 60)
      const c = createGestureController()
      c.down(ptr(grab.x, grab.y, { alt: true }), env)
      const to = at(482 + 100, 60)
      expect(c.move(ptr(to.x, to.y), env)).toMatchObject({ op: 'resize', deltaTick: 100 })
      const back = at(0, 60)
      expect(c.move(ptr(back.x, back.y), env)).toMatchObject({ deltaTick: -239 })
    })

    it('resizes an unselected note alone and selects it at down', () => {
      const { env, at } = setup(
        orientation,
        [note('a', 60, 240, 240), note('b', 62, 240, 240)],
        ['b'],
      )
      const grab = at(482, 60)
      const c = createGestureController()
      expect(c.down(ptr(grab.x, grab.y), env)).toMatchObject({ kind: 'select', ids: ['a'] })
      const to = at(482 + 240, 60)
      expect(c.move(ptr(to.x, to.y), env)).toMatchObject({
        op: 'resize',
        ids: ['a'],
        deltaTick: 240,
      })
    })

    it('resizes the whole selection when the grabbed note is selected', () => {
      const { env, at } = setup(
        orientation,
        [note('a', 60, 240, 240), note('b', 62, 240, 240)],
        ['a', 'b'],
      )
      const grab = at(482, 60)
      const c = createGestureController()
      c.down(ptr(grab.x, grab.y), env)
      const to = at(482 + 240, 60)
      expect(c.move(ptr(to.x, to.y), env)).toMatchObject({
        op: 'resize',
        ids: ['a', 'b'],
        grabbedId: 'a',
      })
    })

    it('treats a resize press that never passes the threshold as a click', () => {
      const { env, at } = setup(
        orientation,
        [note('a', 60, 240, 240), note('b', 62, 0)],
        ['a', 'b'],
      )
      const grab = at(482, 60)
      const c = createGestureController()
      c.down(ptr(grab.x, grab.y), env)
      expect(c.up(ptr(grab.x, grab.y), env)).toEqual({ kind: 'select', ids: ['a'], audition: [] })
    })

    it('reports a move before the start of the piece unclamped, and the command refuses it', () => {
      const { env, at } = setup(orientation, [note('a', 60, 0, 480)], ['a'])
      const project = env.project
      useProjectStore.getState().openProject(project)
      const from = at(200, 60)
      const to = at(200 - 120, 60)
      const c = createGestureController()
      c.down(ptr(from.x, from.y), env)
      const intent = c.move(ptr(to.x, to.y), env)
      expect(intent).toMatchObject({ op: 'move', deltaTick: -120 })
      if (intent.kind !== 'drag' || intent.op !== 'move') throw new Error('not a move')
      const result = tryEdit(moveNotes, {
        noteIds: intent.ids,
        deltaTick: intent.deltaTick,
        deltaPitch: intent.deltaPitch,
      })
      expect(result.ok).toBe(false)
      useProjectStore.getState().closeProject()
    })

    it('snaps a move just before the start to tick 0, and refuses one past half a step', () => {
      const { env, at } = setup(orientation, [note('a', 60, 120, 240)], ['a'])
      const from = at(200, 60)
      const c = createGestureController()
      c.down(ptr(from.x, from.y), env)
      // Target start -100 is inside (-120, 0): snaps to 0, so the delta is -120.
      const near = at(200 - 220, 60)
      expect(c.move(ptr(near.x, near.y), env)).toMatchObject({ op: 'move', deltaTick: -120 })
      // Target start -150 is past half an eighth: the raw delta goes to the command.
      const far = at(200 - 270, 60)
      expect(c.move(ptr(far.x, far.y), env)).toMatchObject({ op: 'move', deltaTick: -270 })
    })

    it('reports any negative target raw with snap off', () => {
      const { env, at } = setup(orientation, [note('a', 60, 120, 240)], ['a'])
      const off = { ...env, gridSetting: 'none' as const }
      const from = at(200, 60)
      const c = createGestureController()
      c.down(ptr(from.x, from.y), off)
      const near = at(200 - 220, 60)
      expect(c.move(ptr(near.x, near.y), off)).toMatchObject({ deltaTick: -220 })
    })

    it('double-click inside the resize zone grabs the edge instead of placing', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], [])
      const pt = at(482, 60)
      expect(createGestureController().doubleClick(ptr(pt.x, pt.y), env)).toEqual({ kind: 'none' })
    })

    it('cancel resets the drag so the release does nothing', () => {
      const { env, at } = setup(orientation, [note('a', 60, 240, 240)], ['a'])
      const from = at(300, 60)
      const to = at(300 + 480, 60)
      const c = createGestureController()
      c.down(ptr(from.x, from.y), env)
      c.move(ptr(to.x, to.y), env)
      c.cancel()
      expect(c.up(ptr(to.x, to.y), env)).toEqual({ kind: 'none' })
    })
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note, Project } from '../../model/types'
import { createFakeEngine } from '../../audio/fake-engine'
import { planKeyboard } from '../../render/keyboard-keys'
import { notchRect, tabRect } from '../../render/markers'
import { playheadCap } from '../../render/playhead'
import {
  noteRect,
  timeDirection,
  type Orientation,
  type Rect,
  type ViewParams,
} from '../../render/transform'
import { viewParams, type CanvasLayout } from '../../render/viewport'
import { canUndoEdit, undoEdit } from '../../state/editing'
import { liveView } from '../../state/follow'
import { usePointerMessageStore } from '../../state/pointer-message-store'
import { createPlaybackController, playback, usePlaybackStore } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { markerPopoverOf, openDrawerOf, splitOf, useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import type { PointerInput } from './gestures'
import { createKeyboardInput } from './keyboard-input'
import { createPointerSession, type PointerSession } from './pointer-session'

type Point = { x: number; y: number }
type Keys = Partial<Pick<PointerInput, 'shift' | 'mod' | 'alt'>>

const note = (id: string, pitch: number, startTick: number): Note => ({
  id,
  pitch,
  startTick,
  durationTicks: 480,
  velocity: 80,
  hand: null,
})

let session: PointerSession
let cursor = ''
const keys = createKeyboardInput()
const sessionHost = {
  playback,
  keys,
  labelWidth: () => 60,
  width: () => 1000,
  invalidate: () => undefined,
  setCursor: (c: string) => {
    cursor = c
  },
}

const open = (
  notes: Note[],
  orientation: Orientation = 'falling',
  change?: (p: Project) => void,
) => {
  const project = createProject({}, sequentialIds('t'))
  const track = project.tracks[0]
  if (!track) throw new Error('no track')
  track.notes = notes
  change?.(project)
  useProjectStore.getState().openProject(project)
  const view = useViewStore.getState()
  view.resetForProject(project)
  view.setCanvasSize({ width: 1000, height: 700 })
  view.setOrientation(orientation)
}

const notes = (): readonly Note[] => useProjectStore.getState().project?.tracks[0]?.notes ?? []
const byId = (id: string): Note | undefined => notes().find((n) => n.id === id)
const selection = (): readonly string[] => useSelectionStore.getState().selection
const message = (): string | undefined => usePointerMessageStore.getState().message?.text
const popover = () => markerPopoverOf(useUiStore.getState())

const current = (): { view: ViewParams; layout: CanvasLayout } => {
  const state = useViewStore.getState()
  const layout = state.canvasLayout
  if (!layout) throw new Error('no layout')
  return { view: viewParams(state, layout), layout }
}
/** The middle of a note-area rect, in canvas coordinates. */
const middle = (r: Rect): Point => {
  const { noteArea } = current().layout
  return { x: noteArea.x + r.x + r.width / 2, y: noteArea.y + r.y + r.height / 2 }
}
const at = (tick: number, pitch: number): Point =>
  middle(noteRect(current().view, { startTick: tick, durationTicks: 0, pitch }))

const ptr = (p: Point, keys: Keys = {}): PointerInput => ({
  shift: false,
  mod: false,
  alt: false,
  button: 0,
  time: 0,
  ...p,
  ...keys,
})
const press = (p: Point, keys?: Keys) => session.down(ptr(p, keys))
const drag = (from: Point, to: Point, keys?: Keys): void => {
  press(from, keys)
  session.move(ptr(to, keys))
}
const release = (p: Point, keys?: Keys): void => {
  session.up(ptr(p, keys))
}
const click = (p: Point, keys?: Keys): void => {
  press(p, keys)
  release(p, keys)
}

beforeEach(() => {
  vi.useFakeTimers()
  cursor = ''
  const view = useViewStore.getState()
  view.setGrid('eighth')
  view.setNewNoteTicks(480)
  view.setActiveHand('right')
  useUiStore.getState().setScreen('editor')
  session = createPointerSession(sessionHost)
})
afterEach(() => {
  session.dispose()
  useUiStore.getState().setScreen('start')
  useProjectStore.getState().closeProject()
  vi.useRealTimers()
})

describe.each<Orientation>(['falling', 'roll'])('pointer session (%s)', (orientation) => {
  it('a double-click places a selected note for the active hand', () => {
    open([], orientation)
    click(at(500, 60))
    session.doubleClick(ptr(at(500, 60)))
    expect(notes()).toMatchObject([
      { pitch: 60, startTick: 480, durationTicks: 480, hand: 'right' },
    ])
    expect(selection()).toEqual([notes()[0]?.id])
    expect(useSelectionStore.getState().insertion).toBeNull()
  })

  it('a double-click goes where the press was, not where the event rounds to', () => {
    open([], orientation)
    click(at(500, 60))
    session.doubleClick(ptr(at(500, 61)))
    expect(notes().map((n) => n.pitch)).toEqual([60])
  })

  it('previews a move, then commits it on release as one undo step', () => {
    open([note('a', 60, 0)], orientation)
    drag(at(240, 60), at(720, 62))
    expect(byId('a')).toMatchObject({ startTick: 0, pitch: 60 })
    expect(session.overlay().preview).toMatchObject({
      refused: false,
      notes: [{ id: 'a', startTick: 480, pitch: 62 }],
    })
    release(at(720, 62))
    expect(byId('a')).toMatchObject({ startTick: 480, pitch: 62 })
    expect(session.overlay().preview).toBeNull()
    undoEdit()
    expect(byId('a')).toMatchObject({ startTick: 0, pitch: 60 })
    expect(canUndoEdit()).toBe(false)
  })

  it('shows why a drag is refused and changes nothing on release', () => {
    open([note('a', 60, 0), note('b', 62, 0)], orientation)
    drag(at(240, 60), at(240, 62))
    expect(session.overlay().preview?.refused).toBe(true)
    expect([...(session.overlay().preview?.hitIds ?? [])]).toEqual(['b'])
    expect(message()).toBe('Would overlap another D4')
    expect(cursor).toBe('not-allowed')
    release(at(240, 62))
    expect(byId('a')?.pitch).toBe(60)
    expect(canUndoEdit()).toBe(false)
    expect(message()).toBeUndefined()
    expect(cursor).not.toBe('not-allowed')
  })

  it('an open marker popover closes when the canvas scrolls', () => {
    open([], orientation)
    click(middle(tabRect(current().view, 1920)))
    expect(popover()).toMatchObject({ kind: 'tab', measure: 2 })
    useViewStore.getState().scrollTime(50)
    expect(popover()).toBeNull()
  })
})

describe('placing', () => {
  it('Alt gives the note to the other hand', () => {
    open([])
    click(at(100, 60), { alt: true })
    session.doubleClick(ptr(at(100, 60), { alt: true }))
    expect(notes()[0]?.hand).toBe('left')
  })

  it('a refused place flashes the note in the way with the reason, then stops', () => {
    open([note('a', 60, 480)])
    click(at(100, 60))
    useViewStore.getState().setNewNoteTicks(960)
    session.doubleClick(ptr(at(100, 60)))
    expect(notes()).toHaveLength(1)
    expect([...(session.overlay().flash?.ids ?? [])]).toEqual(['a'])
    expect(message()).toBe('Would overlap another C4')
    vi.advanceTimersByTime(1100)
    expect(session.overlay().flash).toBeNull()
    expect(message()).toBeUndefined()
  })
})

describe('resizing', () => {
  const end = (tick: number): Point => {
    const p = at(tick, 60)
    // Just inside the note's end.
    return { x: p.x, y: p.y + 1 }
  }

  it('sets the new-note length', () => {
    open([note('a', 60, 0)])
    drag(end(480), end(960))
    release(end(960))
    expect(byId('a')?.durationTicks).toBe(960)
    expect(useViewStore.getState().newNoteTicks).toBe(960)
  })

  it('leaves the new-note length alone when refused', () => {
    open([note('a', 60, 0), note('b', 60, 720)])
    drag(end(480), end(960))
    expect(session.overlay().preview?.refused).toBe(true)
    release(end(960))
    expect(byId('a')?.durationTicks).toBe(480)
    expect(useViewStore.getState().newNoteTicks).toBe(480)
  })
})

describe('copying and canceling', () => {
  it('a Ctrl-drag copies, selects the copy and keeps the original', () => {
    open([note('a', 60, 0)])
    drag(at(240, 60), at(240, 64), { mod: true })
    expect(cursor).toBe('copy')
    expect(session.overlay().preview?.notes.map((n) => n.id)).toEqual(['copy:a'])
    release(at(240, 64), { mod: true })
    expect(notes().map((n) => n.pitch)).toEqual([60, 64])
    expect(selection()).toEqual([notes()[1]?.id])
    expect(cursor).not.toBe('copy')
  })

  it('a canceled drag applies nothing and ends the gesture', () => {
    open([note('a', 60, 0)])
    drag(at(240, 60), at(720, 62))
    expect(useUiStore.getState().gestureActive).toBe(true)
    session.cancel()
    expect(byId('a')).toMatchObject({ startTick: 0, pitch: 60 })
    expect(session.overlay().preview).toBeNull()
    expect(useUiStore.getState().gestureActive).toBe(false)
    release(at(720, 62))
    expect(byId('a')?.pitch).toBe(60)
  })
})

describe('box select', () => {
  it('with Shift, adds to the selection the drag began with', () => {
    open([note('a', 60, 0), note('b', 64, 960), note('c', 67, 960)])
    click(at(240, 60))
    drag(at(2000, 62), at(1000, 68), { shift: true })
    expect([...selection()].sort()).toEqual(['a', 'b', 'c'])
    // Shrinking the box drops what it no longer touches, but never the starting notes.
    session.move(ptr(at(1000, 65), { shift: true }))
    expect([...selection()].sort()).toEqual(['a', 'b'])
    expect(session.overlay().box).not.toBeNull()
    release(at(1000, 65), { shift: true })
    expect(session.overlay().box).toBeNull()
  })
})

describe.each<Orientation>(['falling', 'roll'])(
  'box select over a moving view (%s)',
  (orientation) => {
    // Drawing a frame is what brings the box up to date.
    const frame = () => session.overlay().box
    const later = (): void => {
      useViewStore.getState().scrollTime(6000 * useViewStore.getState().pxPerTick)
    }

    it('stretches as the view scrolls under a still pointer, and keeps notes out of view', () => {
      open([note('a', 60, 960), note('b', 60, 7680)], orientation)
      drag(at(480, 57), at(2400, 63))
      expect(selection()).toEqual(['a'])
      later()
      const box = frame()
      expect([...selection()].sort()).toEqual(['a', 'b'])
      const start = at(480, 57)
      const { noteArea } = current().layout
      expect(box?.x).toBeCloseTo(start.x - noteArea.x)
      expect(box?.y).toBeCloseTo(start.y - noteArea.y)
    })

    it('follows a zoom under a still pointer', () => {
      open([note('a', 60, 960), note('b', 60, 4800)], orientation)
      drag(at(480, 57), at(2400, 63))
      useViewStore.getState().zoomBy(0.25, 0)
      frame()
      expect([...selection()].sort()).toEqual(['a', 'b'])
    })

    it('adds to the selection with Shift', () => {
      open([note('z', 90, 0), note('a', 60, 960), note('b', 60, 7680)], orientation)
      useSelectionStore.getState().pickNotes(['z'])
      drag(at(480, 57), at(2400, 63), { shift: true })
      later()
      frame()
      expect([...selection()].sort()).toEqual(['a', 'b', 'z'])
    })

    it('stops following once released or canceled', () => {
      open([note('a', 60, 960), note('b', 60, 7680)], orientation)
      const end = at(2400, 63)
      drag(at(480, 57), end)
      release(end)
      later()
      expect(frame()).toBeNull()
      expect(selection()).toEqual(['a'])
    })
  },
)

describe('markers', () => {
  const tab = (): Point => middle(tabRect(current().view, 1920))

  it('hovering a tab opens its popup, which closes after the pointer leaves', () => {
    open([])
    session.move(ptr(tab()))
    expect(popover()).toMatchObject({ kind: 'tab', measure: 2 })
    expect(session.overlay().hoverTab).toBe(2)
    session.move(ptr(at(1000, 60)))
    vi.advanceTimersByTime(300)
    expect(popover()).toBeNull()
  })

  it('a clicked popup stays when the pointer leaves', () => {
    open([])
    session.move(ptr(tab()))
    click(tab())
    session.leave()
    vi.advanceTimersByTime(300)
    expect(popover()).toMatchObject({ kind: 'tab', measure: 2 })
  })

  it('hovering a tab never closes an open drawer or editor', () => {
    open([])
    useUiStore.getState().toggleDrawer('look')
    session.move(ptr(tab()))
    expect(openDrawerOf(useUiStore.getState())).toBe('look')
    expect(popover()).toBeNull()
  })

  it('a mid-measure tempo says what it is on hover and opens its editor on click', () => {
    open([], 'falling', (p) => p.tempoChanges.push({ tick: 960, bpm: 90 }))
    const notch = middle(notchRect(current().view, 960))
    session.move(ptr(notch))
    expect(message()).toBe('♩=90, mid-measure')
    click(notch)
    expect(message()).toBeUndefined()
    expect(popover()).toMatchObject({ kind: 'tempo', tick: 960, existing: true })
  })
})

describe('split by pitch', () => {
  it('a key on the on-screen keyboard picks the split pitch while Split is open', () => {
    open([note('a', 60, 0)])
    const { keyboard } = current().layout
    const key: Point = { x: at(0, 64).x, y: keyboard.y + keyboard.height - 2 }
    expect(press(key)).toBe('gesture')
    release(key)
    useUiStore.getState().openSplit(60)
    expect(press(key)).toBe('split-key')
    expect(splitOf(useUiStore.getState())?.pitch).toBe(64)
    expect(useUiStore.getState().gestureActive).toBe(false)
  })
})

describe.each<Orientation>(['falling', 'roll'])('playing the keyboard (%s)', (orientation) => {
  const key = (pitch: number): Point => {
    const { view, layout } = current()
    const rect = planKeyboard(view, layout).find((k) => k.pitch === pitch)?.rect
    if (!rect) throw new Error('key not on screen')
    // White keys: the front, which no black key covers.
    return orientation === 'falling'
      ? { x: rect.x + rect.width / 2, y: rect.y + rect.height - 2 }
      : { x: rect.x + 2, y: rect.y + rect.height / 2 }
  }

  it('holds a key from the press to the release, without touching the arrangement', () => {
    open([note('a', 60, 0)], orientation)
    useSelectionStore.getState().pickNotes(['a'])
    press(key(64))
    expect(keys.held()).toBe(64)
    expect(session.overlay().heldKey).toBe(64)
    release(key(64))
    expect(keys.held()).toBeNull()
    expect(session.overlay().heldKey).toBeNull()
    expect(selection()).toEqual(['a'])
    expect(notes()).toHaveLength(1)
    expect(canUndoEdit()).toBe(false)
  })

  it('moves to the key under the pointer, stops off the keyboard and starts again on it', () => {
    open([], orientation)
    press(key(64))
    session.move(ptr(key(65)))
    expect(keys.held()).toBe(65)
    session.move(ptr(at(1000, 65)))
    expect(keys.held()).toBeNull()
    session.move(ptr(key(62)))
    expect(keys.held()).toBe(62)
    release(key(62))
    session.move(ptr(key(64)))
    expect(keys.held()).toBeNull()
  })

  it('a drag that began on the notes plays nothing over the keyboard', () => {
    open([], orientation)
    drag(at(1000, 60), key(64))
    expect(keys.held()).toBeNull()
  })

  it.each<[string, () => void]>([
    [
      'the pointer is lost',
      () => {
        session.cancel()
      },
    ],
    [
      'the window loses focus',
      () => {
        session.releaseKey()
      },
    ],
    [
      'the view switches',
      () => {
        useViewStore.getState().setOrientation(orientation === 'falling' ? 'roll' : 'falling')
      },
    ],
    [
      'another arrangement opens',
      () => {
        open([], orientation)
      },
    ],
    [
      'the Editor closes',
      () => {
        session.dispose()
      },
    ],
  ])('lets go when %s', (_when, interrupt) => {
    open([], orientation)
    press(key(64))
    interrupt()
    expect(keys.held()).toBeNull()
    session.move(ptr(key(65)))
    expect(keys.held()).toBeNull()
  })

  it('picks the split pitch instead while Split is open', () => {
    open([note('a', 60, 0)], orientation)
    useUiStore.getState().openSplit(60)
    expect(press(key(64))).toBe('split-key')
    expect(keys.held()).toBeNull()
  })
})

describe.each<Orientation>(['falling', 'roll'])('dragging the playhead (%s)', (orientation) => {
  const cap = (): Point => middle(playheadCap(current().view, playback.positionTick()))
  /** `tick` away along the time axis from a point. */
  const later = (p: Point, ticks: number): Point => {
    const { x, y } = timeDirection(current().view)
    const px = ticks * current().view.time.pxPerTick
    return { x: p.x + x * px, y: p.y + y * px }
  }

  beforeEach(() => {
    playback.reset()
  })

  it('seeks, snapped, without an undo step or a change of selection', () => {
    open([note('a', 60, 480)], orientation)
    useSelectionStore.getState().pickNotes(['a'])
    playback.seek(960)
    const from = cap()
    drag(from, later(from, 500))
    expect(playback.positionTick()).toBe(1440)
    expect(useUiStore.getState().gestureActive).toBe(true)
    release(later(from, 500))
    expect(playback.positionTick()).toBe(1440)
    expect(useUiStore.getState().gestureActive).toBe(false)
    expect(selection()).toEqual(['a'])
    expect(canUndoEdit()).toBe(false)
  })

  it('lands between grid lines with snap off', () => {
    open([], orientation)
    useViewStore.getState().toggleSnap()
    playback.seek(960)
    const from = cap()
    drag(from, later(from, 510))
    expect(playback.positionTick()).toBeCloseTo(1470, -0.5)
    useViewStore.getState().toggleSnap()
  })

  it('never goes before the start, and a cancelled drag goes back', () => {
    open([], orientation)
    playback.seek(960)
    const from = cap()
    drag(from, later(from, -3000))
    expect(playback.positionTick()).toBe(0)
    session.cancel()
    expect(playback.positionTick()).toBe(960)
  })

  it('a press that doesn’t move leaves it where it is', () => {
    open([], orientation)
    playback.seek(1000)
    click(cap())
    expect(playback.positionTick()).toBe(1000)
  })

  it('shows its cap only while the pointer is near it or drags it', () => {
    open([], orientation)
    playback.seek(960)
    const from = cap()
    const shown = (): string => session.overlay().playhead
    expect(shown()).toBe('idle')
    session.move(ptr(at(3000, 60)))
    expect(shown()).toBe('idle')
    session.move(ptr(later(from, 120)))
    expect(shown()).toBe('near')
    drag(from, later(from, 1500))
    expect(shown()).toBe('dragging')
    release(later(from, 1500))
    expect(shown()).toBe('near')
    session.leave()
    expect(shown()).toBe('idle')
  })

  it('shares measure 1’s corner with the add tab', () => {
    open([], orientation)
    const tab = middle(tabRect(current().view, 0))
    const corner = cap()
    click({ ...tab, ...(orientation === 'falling' ? { x: 20 } : { y: 20 }) })
    expect(popover()?.kind).toBe('tab')
    useUiStore.getState().closePanel('marker')
    click(corner)
    expect(popover()).toBeNull()
  })
})

it('dragging the playhead while playing pauses, then carries on', async () => {
  open([note('a', 60, 0), note('b', 60, 9600)])
  const engine = createFakeEngine()
  const player = createPlaybackController({ playbackEngine: () => Promise.resolve(engine) })
  session.dispose()
  session = createPointerSession({ ...sessionHost, playback: player })
  await player.play()
  const from = middle(playheadCap(current().view, 0))
  drag(from, { x: from.x, y: from.y - 96 })
  expect(usePlaybackStore.getState().status).toBe('stopped')
  release({ x: from.x, y: from.y - 96 })
  await vi.waitFor(() => {
    expect(usePlaybackStore.getState().status).toBe('playing')
  })
  expect(player.positionTick()).toBe(960)
  player.dispose()
})

describe('while the music plays', () => {
  beforeEach(() => {
    open([note('a', 60, 0), note('b', 64, 4800), note('c', 60, 48000)])
    vi.spyOn(playback, 'positionTick').mockImplementation(() => 4320)
    usePlaybackStore.setState({ status: 'playing' })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    usePlaybackStore.setState({ status: 'stopped' })
  })
  const live = (): Point => {
    const state = liveView()
    const layout = useViewStore.getState().canvasLayout
    if (!layout) throw new Error('no layout')
    return middle(
      noteRect(viewParams(state, layout), { pitch: 64, startTick: 4800, durationTicks: 480 }),
    )
  }

  it('a click selects the note drawn under the pointer', () => {
    click(live())
    expect(selection()).toEqual(['b'])
  })

  it('a box keeps its start while the view follows the playhead', () => {
    const from = live()
    // Below note b and to its left, ending above it.
    drag({ x: from.x - 60, y: from.y + 40 }, { x: from.x + 20, y: from.y - 40 })
    expect(selection()).toEqual(['b'])
    vi.spyOn(playback, 'positionTick').mockImplementation(() => 9600)
    session.overlay()
    expect(selection()).toEqual(['b'])
    expect(session.overlay().box?.height).toBeLessThan(-400)
  })

  it('hovering a tab opens nothing', () => {
    const layout = useViewStore.getState().canvasLayout
    if (!layout) throw new Error('no layout')
    session.move(ptr(middle(tabRect(viewParams(liveView(), layout), 5760))))
    expect(popover()).toBeNull()
  })
})

// Everything between a pointer event on the note canvas and its result: gestures become
// edits, selection, previews, hover, hints and messages. It works on the stores and has
// no DOM, so tests drive it the way the canvas does. Points are canvas coordinates.
import { DEFAULT_VELOCITY } from '@shared/constants'
import { addNotes, copyNotesBy, moveNotes, resizeNotes } from '../../model/commands/notes'
import type { CommandResult } from '../../model/commands/types'
import { positionAt } from '../../model/time/meter'
import type { Project } from '../../model/types'
import { endEdgeAt } from '../../render/hit-test'
import { keyAt, planKeyboard } from '../../render/keyboard-keys'
import {
  labelParts,
  labelRect,
  labelText,
  notchParts,
  notchRect,
  tabRect,
  type MarkerLabel,
  type MarkerTarget,
} from '../../render/markers'
import type { EditorOverlay } from '../../render/overlay'
import { nearPlayheadCap, onPlayheadCap } from '../../render/playhead'
import { snapStartTick } from '../../render/snapping'
import {
  musicAt,
  noteRect,
  timeDirection,
  type Rect,
  type ViewParams,
} from '../../render/transform'
import { viewParams, type CanvasLayout } from '../../render/viewport'
import { audition } from '../../state/audio'
import { performEdit, tryEdit } from '../../state/editing'
import { liveView, stopFollowing } from '../../state/follow'
import { usePlaybackStore, type PlaybackController } from '../../state/playback'
import { usePointerMessageStore } from '../../state/pointer-message-store'
import { useProjectStore } from '../../state/project-store'
import { shownInsertion, useSelectionStore } from '../../state/selection-store'
import { markerPopoverOf, openDrawerOf, splitOf, useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import { tabHover } from '../markers/hover-close'
import { inStage } from '../markers/marker-actions'
import {
  createGestureController,
  DRAG_THRESHOLD_PX,
  type GestureEnv,
  type Intent,
  type PointerInput,
} from './gestures'
import type { KeyboardInput } from './keyboard-input'
import { refusalMessage } from './refusal'
import {
  clearRefusalFlash,
  flashRefusal,
  getRefusalFlash,
  messageAnchorIds,
  subscribeRefusalFlash,
} from './refusal-flash'
import { clampSplitPitch } from './split'

/** Screen px between the pointer and its message. */
const MESSAGE_OFFSET_PX = 12
/** Keeps the message inside the canvas; a rough width, since it is not measured. */
const MESSAGE_WIDTH_PX = 190

/** What the session needs from the canvas it runs on. */
export type PointerSessionHost = {
  /** A change label's drawn width in px. */
  labelWidth(label: MarkerLabel): number
  /** The canvas's width in CSS px. */
  width(): number
  /** The overlay changed; draw again. */
  invalidate(): void
  /** A CSS cursor, or '' for the default. */
  setCursor(cursor: string): void
  playback: Pick<PlaybackController, 'play' | 'pause' | 'seek' | 'positionTick'>
  /** Where presses on the on-screen keyboard go. */
  keys: KeyboardInput
}

// Function properties, not methods, so they can be passed around unbound.
export interface PointerSession {
  /**
   * 'gesture' when moves and the release belong to it now, 'split-key' when the press
   * picked the split pitch on the on-screen keyboard, null when nothing took it.
   */
  down: (p: PointerInput) => 'gesture' | 'split-key' | null
  move: (p: PointerInput) => void
  up: (p: PointerInput) => void
  /** Drops a gesture in progress without applying anything. */
  cancel: () => void
  /** Lets go of a held key on the on-screen keyboard; other gestures carry on. */
  releaseKey: () => void
  /** The pointer left the canvas. */
  leave: () => void
  doubleClick: (p: PointerInput) => void
  /** What the pointer and selection add to the current frame. */
  overlay: (frameTimeMs?: number) => EditorOverlay
  dispose: () => void
}

type DragIntent = Extract<Intent, { kind: 'drag' }>

/** Everything a pointer event is judged against, read fresh from the stores each time. */
type Env = GestureEnv & { layout: CanvasLayout }

/** Runs the drag's command: only a release commits, a move just previews. */
const runDrag = (intent: DragIntent, commit: boolean): CommandResult => {
  if (intent.op !== 'resize') {
    const args = {
      noteIds: intent.ids,
      deltaTick: intent.deltaTick,
      deltaPitch: intent.deltaPitch,
    }
    if (intent.op === 'copy') {
      return commit ? performEdit(copyNotesBy, args, 'created') : tryEdit(copyNotesBy, args)
    }
    return commit ? performEdit(moveNotes, args) : tryEdit(moveNotes, args)
  }
  const args = { noteIds: intent.ids, edge: 'end' as const, deltaTick: intent.deltaTick }
  return commit ? performEdit(resizeNotes, args) : tryEdit(resizeNotes, args)
}

const dragPreview = (
  intent: DragIntent,
  project: Project,
  result: CommandResult,
): NonNullable<EditorOverlay['preview']> => {
  const ids = new Set(intent.ids)
  const copying = intent.op === 'copy'
  const notes = project.tracks
    .flatMap((t) => t.notes)
    .filter((n) => ids.has(n.id))
    .map((n) => ({
      // A copy's own ID keeps the original on screen.
      id: copying ? `copy:${n.id}` : n.id,
      hand: n.hand,
      pitch: n.pitch + (intent.op === 'resize' ? 0 : intent.deltaPitch),
      startTick: n.startTick + (intent.op === 'resize' ? 0 : intent.deltaTick),
      durationTicks: n.durationTicks + (intent.op === 'resize' ? intent.deltaTick : 0),
    }))
  const hitIds = new Set(
    !result.ok && (result.reason === 'overlap' || result.reason === 'out-of-range')
      ? // A copy can hit the notes it was made from.
        result.noteIds.filter((id) => copying || !ids.has(id))
      : [],
  )
  return { notes, refused: !result.ok, hitIds }
}

const sameView = (a: ViewParams, b: ViewParams): boolean =>
  a.orientation === b.orientation &&
  a.time.pxPerTick === b.time.pxPerTick &&
  a.scrollTick === b.scrollTick &&
  a.pitchScrollPx === b.pitchScrollPx &&
  a.pitch === b.pitch

const resizeCursor = (view: ViewParams): string =>
  timeDirection(view).x === 0 ? 'ns-resize' : 'ew-resize'

// The tab whose popup is open stays lit, like a hovered one.
const openTabMeasure = (): number | null => {
  const popover = markerPopoverOf(useUiStore.getState())
  return popover?.kind === 'tab' ? popover.measure : null
}

export const createPointerSession = (host: PointerSessionHost): PointerSession => {
  const controller = createGestureController()

  // Pointer state that only the draw loop reads, kept out of the stores on purpose.
  let hoverId: string | null = null
  // The measure whose add tab is under the pointer.
  let hoverTab: number | null = null
  let box: Rect | null = null
  // The selection when a box drag began, for shift-drag to add to.
  let boxBase: readonly string[] | null = null
  // The view the box was last worked out for.
  let boxView: ViewParams | null = null
  let dragging = false
  // The press began on the on-screen keyboard, so until its release the pointer plays keys.
  let playingKeys = false
  /** Where the pointer last was on the canvas; null when it is elsewhere. */
  let pointerAt: PointerInput | null = null
  /** As last drawn. */
  let shownPlayhead: EditorOverlay['playhead'] = 'idle'
  // The playhead's cap is being dragged. `offsetTick` keeps the grabbed spot under the pointer.
  let playheadDrag: {
    x: number
    y: number
    fromTick: number
    offsetTick: number
    moved: boolean
    wasPlaying: boolean
  } | null = null
  // A move or resize drag shown at its would-be place, accepted or refused.
  let preview: EditorOverlay['preview'] = null
  // The cursor the pointer's hover picked; a refused preview overrides it.
  let hoverCursor = ''
  let copying = false
  // The mid-measure tempo whose hint shows.
  let hintTick: number | null = null
  // Where the last press was. dblclick reports whole pixels only, which can be the
  // next key over from the one pressed.
  let pressedAt: { x: number; y: number } | null = null
  let flashTimer: ReturnType<typeof setTimeout> | undefined
  // Rebuilt only when the selection changes, so a frame allocates nothing.
  let selectionSet: { source: readonly string[]; set: ReadonlySet<string> } = {
    source: [],
    set: new Set(),
  }
  let flashSource: ReturnType<typeof getRefusalFlash> = null
  let flashOverlay: EditorOverlay['flash'] = null

  const readEnv = (frameTimeMs?: number): Env | null => {
    const project = useProjectStore.getState().project
    const view = useViewStore.getState()
    const layout = view.canvasLayout
    if (!project || !layout) return null
    return {
      layout,
      view: viewParams(liveView(frameTimeMs), layout),
      project,
      selection: useSelectionStore.getState().selection,
      grid: view.grid,
      gridSetting: view.gridSetting(),
      newNoteTicks: view.newNoteTicks,
      labelWidth: (label) => host.labelWidth(label),
    }
  }
  /** Relative to the note area's corner, as the controller expects. */
  const inNoteArea = (p: PointerInput, { layout }: Env): PointerInput => ({
    ...p,
    x: p.x - layout.noteArea.x,
    y: p.y - layout.noteArea.y,
  })

  const setHover = (id: string | null): void => {
    if (id === hoverId) return
    hoverId = id
    host.invalidate()
  }
  const applyCursor = (): void => {
    host.setCursor(preview?.refused ? 'not-allowed' : copying ? 'copy' : hoverCursor)
  }
  const cursorAt = (p: PointerInput, env: Env): string => {
    const { viewport } = env.view
    if (p.x < 0 || p.y < 0 || p.x >= viewport.width || p.y >= viewport.height) return ''
    const notes = env.project.tracks.flatMap((t) => t.notes)
    // Shift or Ctrl on an edge grabs the note body instead, as on press.
    const target = controller.hover(p, env)
    if (target?.kind === 'marker') return 'pointer'
    if (!p.shift && !p.mod && endEdgeAt(env.view, notes, p.x, p.y) !== null)
      return resizeCursor(env.view)
    return target !== null ? 'move' : ''
  }

  /** Where a marker sits in the stage, for anchoring its popover. */
  const markerAnchor = (target: MarkerTarget, { layout, view, project }: Env): Rect => {
    if (target.kind === 'tab') return inStage(layout, tabRect(view, target.tick))
    if (target.kind === 'notch') return inStage(layout, notchRect(view, target.tick))
    const label = { ...target, parts: labelParts(project, target.tick) }
    return inStage(layout, labelRect(view, target.tick, host.labelWidth(label)))
  }

  const openMarker = (target: MarkerTarget, env: Env): void => {
    const anchor = markerAnchor(target, env)
    const ui = useUiStore.getState()
    if (target.kind === 'notch') {
      const { measure } = positionAt(env.project.meterChanges, target.tick)
      ui.openMarkerPopover({ kind: 'tempo', tick: target.tick, measure, existing: true, anchor })
      return
    }
    ui.openMarkerPopover({ kind: 'tab', measure: target.measure, tick: target.tick, anchor })
  }

  // Hovering a tab opens its popup, unless an editor is open (hovering must not
  // throw away a half-typed tempo). It closes again once the pointer has left
  // both the tab and the popup.
  const setHoverTab = (target: MarkerTarget | null, env: Env): void => {
    const tab = target?.kind === 'tab' ? target : null
    const measure = tab?.measure ?? null
    if (measure === hoverTab) return
    if (hoverTab !== null) tabHover.leave('tab')
    hoverTab = measure
    host.invalidate()
    // Tabs pass under a still pointer while the music plays.
    if (!tab || usePlaybackStore.getState().status === 'playing') return
    const popover = markerPopoverOf(useUiStore.getState())
    if (popover?.kind === 'tab' && popover.measure === tab.measure) {
      tabHover.enter('tab')
      return
    }
    if (popover && popover.kind !== 'tab') return
    // Passing over a tab must not close a drawer that is being used; a click does.
    if (openDrawerOf(useUiStore.getState()) !== null) return
    openMarker(tab, env)
    tabHover.arm()
  }

  // The message is set only when its text or position changes (the store ignores
  // equal values).
  const setMessage = (text: string | null, x: number, y: number): void => {
    const store = usePointerMessageStore.getState()
    if (text === null) {
      store.setMessage(null)
      return
    }
    const room = Math.max(0, host.width() - MESSAGE_WIDTH_PX)
    store.setMessage({ text, x: Math.round(Math.min(x, room)), y: Math.round(y) })
  }

  const clearHint = (): void => {
    if (hintTick === null) return
    hintTick = null
    usePointerMessageStore.getState().setMessage(null)
  }
  // A hovered tempo notch says what it is, beside it. Its editor says the same.
  const setHint = (target: MarkerTarget | null, env: Env): void => {
    if (target?.kind !== 'notch' || markerPopoverOf(useUiStore.getState()) !== null) {
      clearHint()
      return
    }
    if (target.tick === hintTick) return
    hintTick = target.tick
    const r = inStage(env.layout, notchRect(env.view, target.tick))
    const hint = notchParts(env.project, target.tick)
    usePointerMessageStore.getState().setMessage({
      text: labelText(hint),
      hint,
      x: Math.round(r.x + r.width + MESSAGE_OFFSET_PX),
      y: Math.round(r.y),
    })
  }

  const clearPreview = (): void => {
    if (!preview) return
    preview = null
    setMessage(null, 0, 0)
    applyCursor()
    host.invalidate()
  }

  // A refused edit without a drag: show the message beside the selection, then hide it.
  const showFlash = (): void => {
    clearTimeout(flashTimer)
    host.invalidate()
    const flash = getRefusalFlash()
    const env = readEnv()
    if (!flash || !env) {
      setMessage(null, 0, 0)
      return
    }
    const beside = messageAnchorIds(env.selection, flash.ids)
    let right = -Infinity
    let top = Infinity
    for (const note of env.project.tracks.flatMap((t) => t.notes)) {
      if (!beside.has(note.id)) continue
      const r = noteRect(env.view, note)
      right = Math.max(right, r.x + r.width)
      top = Math.min(top, r.y)
    }
    const area = env.layout.noteArea
    setMessage(
      Number.isFinite(right) ? flash.message : null,
      area.x + right + MESSAGE_OFFSET_PX,
      area.y + top,
    )
    flashTimer = setTimeout(
      () => {
        clearRefusalFlash()
        setMessage(null, 0, 0)
      },
      Math.max(0, flash.until - performance.now()),
    )
  }

  const applyDrag = (intent: DragIntent, p: PointerInput, env: Env): void => {
    const unchanged = intent.deltaTick === 0 && (intent.op === 'resize' || intent.deltaPitch === 0)
    copying = intent.op === 'copy' && !intent.done
    applyCursor()
    if (intent.done) {
      clearPreview()
      // A refused release changes nothing and makes no undo step.
      if (unchanged) return
      const result = runDrag(intent, true)
      // The copies are the current place now, like a note just placed.
      if (result.ok && intent.op === 'copy') useSelectionStore.getState().setInsertion(null)
      // Only a resize that went through sets the new-note length (UI_SPEC §6.3).
      if (result.ok && intent.op === 'resize') {
        const grabbed = result.project.tracks
          .flatMap((t) => t.notes)
          .find((n) => n.id === intent.grabbedId)
        if (grabbed) useViewStore.getState().setNewNoteTicks(grabbed.durationTicks)
      }
      return
    }
    if (unchanged) {
      clearPreview()
      return
    }
    const result = runDrag(intent, false)
    preview = dragPreview(intent, env.project, result)
    const area = env.layout.noteArea
    setMessage(
      refusalMessage(env.project, result, intent.op === 'copy' ? [] : intent.ids),
      p.x + area.x + MESSAGE_OFFSET_PX,
      p.y + area.y + MESSAGE_OFFSET_PX,
    )
    applyCursor()
    host.invalidate()
  }

  const place = (intent: Extract<Intent, { kind: 'place' }>, project: Project): void => {
    const track = project.tracks[0]
    if (!track) return
    const { activeHand } = useViewStore.getState()
    const otherHand = activeHand === 'left' ? 'right' : 'left'
    const result = performEdit(
      addNotes,
      {
        trackId: track.id,
        notes: [
          {
            pitch: intent.pitch,
            startTick: intent.tick,
            durationTicks: intent.durationTicks,
            velocity: DEFAULT_VELOCITY,
            hand: intent.otherHand ? otherHand : activeHand,
          },
        ],
      },
      'created',
    )
    if (result.ok) {
      useSelectionStore.getState().setInsertion(null)
      audition(result.createdIds)
    } else {
      // There was no drag to preview it, so the notes in the way flash (D10).
      flashRefusal(result)
    }
  }

  const apply = (intent: Intent, p: PointerInput, env: Env): void => {
    const selection = useSelectionStore.getState()
    switch (intent.kind) {
      case 'none':
        return
      case 'marker':
        // A clicked popup stays until Esc or a click outside.
        tabHover.disarm()
        // Its popup is placed once, so the view must hold still under it.
        stopFollowing()
        openMarker(intent.target, readEnv() ?? env)
        return
      case 'drag':
        applyDrag(intent, p, env)
        return
      case 'place':
        place(intent, env.project)
        return
      case 'select':
        selection.pickNotes(intent.ids)
        // Only a click names notes to hear; box select never does.
        audition(intent.audition)
        return
      case 'insertion':
        selection.setInsertion({ tick: intent.tick, pitch: intent.pitch })
        selection.setSelection([])
        return
      case 'box': {
        boxBase ??= selection.selection
        const ids = intent.additive ? [...new Set([...boxBase, ...intent.ids])] : intent.ids
        selection.pickNotes(ids)
        box = intent.done ? null : intent.rect
        boxView = env.view
        if (intent.done) boxBase = null
        host.invalidate()
      }
    }
  }

  /** Stretches an open box when the view moved, by hand or with the music, under a still pointer. */
  const refreshBox = (frameTimeMs?: number): void => {
    if (!box || !boxView || !pointerAt) return
    const env = readEnv(frameTimeMs)
    if (!env || sameView(env.view, boxView)) return
    const p = inNoteArea(pointerAt, env)
    apply(controller.move(p, env), p, env)
  }

  const keyUnder = (p: PointerInput, { view, layout }: Env): number | null =>
    keyAt(planKeyboard(view, layout), p.x, p.y)
  const holdKey = (pitch: number | null): void => {
    if (pitch === host.keys.held()) return
    host.keys.hold(pitch)
    host.invalidate()
  }
  const releaseKey = (): void => {
    playingKeys = false
    holdKey(null)
  }

  /** While Split is open, a key on the on-screen keyboard picks the split pitch. */
  const pickSplitKey = (p: PointerInput, env: Env): boolean => {
    const ui = useUiStore.getState()
    if (!splitOf(ui)) return false
    const pitch = keyUnder(p, env)
    if (pitch === null) return false
    ui.setSplitPitch(clampSplitPitch(pitch, env.project.layout))
    return true
  }

  /** Worked out for each frame, since the playhead can move under a still pointer. */
  const playheadState = (): EditorOverlay['playhead'] => {
    if (playheadDrag) return 'dragging'
    if (!pointerAt || dragging) return 'idle'
    const env = readEnv()
    if (!env) return 'idle'
    const p = inNoteArea(pointerAt, env)
    return nearPlayheadCap(env.view, host.playback.positionTick(), p.x, p.y) ? 'near' : 'idle'
  }
  const trackPointer = (at: PointerInput | null): void => {
    pointerAt = at
    if (playheadState() !== shownPlayhead) host.invalidate()
  }

  const onCap = (p: PointerInput, env: Env): boolean =>
    onPlayheadCap(env.view, host.playback.positionTick(), p.x, p.y)

  const grabPlayhead = (p: PointerInput, env: Env): void => {
    const wasPlaying = usePlaybackStore.getState().status !== 'stopped'
    // Held still under the pointer, and silent, while it's dragged.
    if (wasPlaying) host.playback.pause()
    const fromTick = host.playback.positionTick()
    playheadDrag = {
      x: p.x,
      y: p.y,
      fromTick,
      offsetTick: fromTick - musicAt(env.view, p.x, p.y).tick,
      moved: false,
      wasPlaying,
    }
  }
  const dragPlayhead = (p: PointerInput, env: Env): void => {
    if (!playheadDrag) return
    playheadDrag.moved ||=
      Math.hypot(p.x - playheadDrag.x, p.y - playheadDrag.y) > DRAG_THRESHOLD_PX
    if (!playheadDrag.moved) return
    const tick = musicAt(env.view, p.x, p.y).tick + playheadDrag.offsetTick
    const to = snapStartTick(env.project.meterChanges, tick, env.gridSetting)
    if (to !== host.playback.positionTick()) host.playback.seek(to)
  }
  const dropPlayhead = (): void => {
    const resume = playheadDrag?.wasPlaying === true
    playheadDrag = null
    if (resume) void host.playback.play()
  }

  const endGesture = (): void => {
    dragging = false
    useUiStore.getState().setGestureActive(false)
  }
  const cancel = (): void => {
    releaseKey()
    if (!dragging) return
    endGesture()
    if (playheadDrag) {
      if (playheadDrag.moved) host.playback.seek(playheadDrag.fromTick)
      dropPlayhead()
      return
    }
    controller.cancel()
    box = null
    boxBase = null
    copying = false
    applyCursor()
    clearPreview()
    host.invalidate()
  }

  const offFlash = subscribeRefusalFlash(showFlash)
  // A marker popover is placed once, at open; it doesn't follow the canvas (call),
  // so anything that moves the canvas closes it.
  const offViewMoves = useViewStore.subscribe((s, prev) => {
    // The keys are laid out anew: the view switched, the canvas was resized or another
    // arrangement opened. The held one may be somewhere else now, or gone.
    if (s.canvasLayout !== prev.canvasLayout) releaseKey()
    const moved =
      s.scrollTick !== prev.scrollTick ||
      s.pxPerTick !== prev.pxPerTick ||
      s.pitchScrollPx !== prev.pitchScrollPx ||
      s.orientation !== prev.orientation ||
      s.canvasSize !== prev.canvasSize
    if (!moved) return
    clearHint()
    useUiStore.getState().closePanel('marker')
  })

  return {
    down: (at) => {
      // Only the primary button starts a gesture.
      if (at.button !== 0) return null
      pressedAt = { x: at.x, y: at.y }
      const env = readEnv()
      if (!env) return null
      if (pickSplitKey(at, env)) return 'split-key'
      clearHint()
      const key = keyUnder(at, env)
      if (key !== null) {
        playingKeys = true
        holdKey(key)
        return 'gesture'
      }
      dragging = true
      useUiStore.getState().setGestureActive(true)
      const p = inNoteArea(at, env)
      if (onCap(p, env)) {
        grabPlayhead(p, env)
        host.invalidate()
      } else apply(controller.down(p, env), p, env)
      return 'gesture'
    },
    move: (at) => {
      trackPointer(at)
      const env = readEnv()
      if (!env) return
      if (playingKeys) {
        holdKey(keyUnder(at, env))
        return
      }
      const p = inNoteArea(at, env)
      if (dragging) {
        if (playheadDrag) {
          dragPlayhead(p, env)
          return
        }
        apply(controller.move(p, env), p, env)
        return
      }
      // The cap is over whatever is under it.
      const cap = onCap(p, env)
      const target = cap ? null : controller.hover(p, env)
      const marker = target?.kind === 'marker' ? target.target : null
      setHover(target?.kind === 'note' ? target.id : null)
      setHoverTab(marker, env)
      setHint(marker, env)
      hoverCursor = cap ? resizeCursor(env.view) : cursorAt(p, env)
      applyCursor()
    },
    up: (at) => {
      releaseKey()
      if (!dragging) return
      const env = readEnv()
      if (!env) {
        cancel()
        return
      }
      endGesture()
      const p = inNoteArea(at, env)
      if (playheadDrag) {
        dragPlayhead(p, env)
        dropPlayhead()
        trackPointer(at)
        return
      }
      apply(controller.up(p, env), p, env)
    },
    cancel,
    releaseKey,
    leave: () => {
      if (dragging) return
      trackPointer(null)
      setHover(null)
      clearHint()
      if (hoverTab !== null) {
        hoverTab = null
        tabHover.leave('tab')
        host.invalidate()
      }
      hoverCursor = ''
      applyCursor()
    },
    doubleClick: (at) => {
      const env = readEnv()
      if (!env) return
      const p = inNoteArea({ ...at, ...pressedAt }, env)
      apply(controller.doubleClick(p, env), p, env)
    },
    overlay: (frameTimeMs) => {
      refreshBox(frameTimeMs)
      const selected = useSelectionStore.getState()
      if (selectionSet.source !== selected.selection) {
        selectionSet = { source: selected.selection, set: new Set(selected.selection) }
      }
      const flash = getRefusalFlash()
      if (flash !== flashSource) {
        flashSource = flash
        flashOverlay = flash ? { ids: flash.ids, until: flash.until } : null
      }
      shownPlayhead = playheadState()
      return {
        selection: selectionSet.set,
        hoverId,
        box,
        insertion: shownInsertion(selected),
        preview,
        flash: flashOverlay,
        split: splitOf(useUiStore.getState()),
        hoverTab: openTabMeasure() ?? hoverTab,
        playhead: shownPlayhead,
        heldKey: host.keys.held(),
      }
    },
    dispose: () => {
      releaseKey()
      clearTimeout(flashTimer)
      offFlash()
      offViewMoves()
      clearRefusalFlash()
      usePointerMessageStore.getState().setMessage(null)
      useUiStore.getState().setGestureActive(false)
    },
  }
}

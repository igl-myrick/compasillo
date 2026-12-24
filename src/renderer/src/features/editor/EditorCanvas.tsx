// The note canvas. React mounts it once; after that the stores drive drawing through
// the draw loop, so scrolling and zooming never re-render React.
import { useEffect, useRef } from 'react'
import { DEFAULT_VELOCITY } from '@shared/constants'
import { addNotes, copyNotesBy, moveNotes, resizeNotes } from '../../model/commands/notes'
import type { CommandResult } from '../../model/commands/types'
import type { Project } from '../../model/types'
import { createCanvas2DRenderer } from '../../render/canvas2d/canvas2d-renderer'
import { createDrawLoop } from '../../render/draw-loop'
import { endEdgeAt } from '../../render/hit-test'
import { keyAt, planKeyboard } from '../../render/keyboard-keys'
import { positionAt } from '../../model/time/meter'
import {
  labelParts,
  labelRect,
  labelText,
  notchParts,
  notchRect,
  planMarkers,
  tabRect,
  type MarkerTarget,
} from '../../render/markers'
import type { EditorOverlay } from '../../render/overlay'
import { noteRect, visibleTickRange, type Rect, type ViewParams } from '../../render/transform'
import { viewParams } from '../../render/viewport'
import { wheelAction } from '../../render/wheel'
import { audition, startAudio, useAudioStore } from '../../state/audio'
import { performEdit, tryEdit } from '../../state/editing'
import { usePointerMessageStore } from '../../state/pointer-message-store'
import { useProjectStore } from '../../state/project-store'
import { shownInsertion, useSelectionStore } from '../../state/selection-store'
import { useSettingsStore } from '../../state/settings-store'
import { useThemeStore } from '../../state/theme-store'
import { useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import {
  createGestureController,
  type GestureEnv,
  type Intent,
  type PointerInput,
} from './gestures'
import { tabHover } from '../markers/hover-close'
import { inStage } from '../markers/marker-actions'
import { PointerMessage } from './PointerMessage'
import { clampSplitPitch } from './split'
import { refusalMessage } from './refusal'
import {
  clearRefusalFlash,
  flashRefusal,
  getRefusalFlash,
  messageAnchorIds,
  subscribeRefusalFlash,
} from './refusal-flash'
import styles from './EditorCanvas.module.css'

/** Screen px between the pointer and its message. */
const MESSAGE_OFFSET_PX = 12
/** Keeps the message inside the host; a rough width, since it is not measured. */
const MESSAGE_WIDTH_PX = 190

type DragIntent = Extract<Intent, { kind: 'drag' }>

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

// Which screen axis time runs along comes from the transform: a longer copy of a note
// grows along it. Nothing here names an orientation.
const resizeCursor = (view: ViewParams): string => {
  const probe = { startTick: 0, durationTicks: 1, pitch: 60 }
  const short = noteRect(view, probe)
  const long = noteRect(view, { ...probe, durationTicks: 1000 })
  return long.width > short.width ? 'ew-resize' : 'ns-resize'
}

export function EditorCanvas(): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) return
    const renderer = createCanvas2DRenderer(canvas)
    let dpr = window.devicePixelRatio
    const controller = createGestureController()

    // Pointer state that only the draw loop reads, kept out of the stores on purpose.
    let hoverId: string | null = null
    // The measure whose add tab is under the pointer.
    let hoverTab: number | null = null
    let box: Rect | null = null
    // The selection when a box drag began, for shift-drag to add to.
    let boxBase: readonly string[] | null = null
    let dragging = false
    // A move or resize drag shown at its would-be place, accepted or refused.
    let preview: EditorOverlay['preview'] = null
    // The cursor the pointer's hover picked; a refused preview overrides it.
    let hoverCursor = ''
    let copying = false
    let flashTimer: number | undefined
    // Rebuilt only when the selection changes, so a frame allocates nothing.
    let selectionSet: { source: readonly string[]; set: ReadonlySet<string> } = {
      source: [],
      set: new Set(),
    }
    // The tab whose popup is open stays lit, like a hovered one.
    const openTabMeasure = (): number | null => {
      const popover = useUiStore.getState().markerPopover
      return popover?.kind === 'tab' ? popover.measure : null
    }
    let flashSource: ReturnType<typeof getRefusalFlash> = null
    let flashOverlay: EditorOverlay['flash'] = null
    const overlay = (): EditorOverlay => {
      const { selection } = useSelectionStore.getState()
      if (selectionSet.source !== selection) {
        selectionSet = { source: selection, set: new Set(selection) }
      }
      const flash = getRefusalFlash()
      if (flash !== flashSource) {
        flashSource = flash
        flashOverlay = flash ? { ids: flash.ids, until: flash.until } : null
      }
      return {
        selection: selectionSet.set,
        hoverId,
        box,
        insertion: shownInsertion(useSelectionStore.getState()),
        preview,
        flash: flashOverlay,
        split: useUiStore.getState().split,
        hoverTab: openTabMeasure() ?? hoverTab,
      }
    }

    const draw = (): void => {
      const project = useProjectStore.getState().project
      const view = useViewStore.getState()
      const layout = view.canvasLayout
      if (!project || !layout) return
      renderer.draw({
        project,
        layout,
        grid: view.grid,
        newNoteTicks: view.newNoteTicks,
        theme: useThemeStore.getState().theme,
        overlay: overlay(),
        view: viewParams(view, layout),
        handBars: useSettingsStore.getState().handSideBars,
      })
      // A flash ends by the clock, not by any store change, so keep drawing until then.
      const flash = getRefusalFlash()
      if (flash && performance.now() < flash.until) loop.invalidate()
    }
    const loop = createDrawLoop({ draw })

    const gestureEnv = (): GestureEnv | null => {
      const project = useProjectStore.getState().project
      const view = useViewStore.getState()
      const layout = view.canvasLayout
      if (!project || !layout) return null
      return {
        view: viewParams(view, layout),
        project,
        selection: useSelectionStore.getState().selection,
        grid: view.grid,
        gridSetting: view.gridSetting(),
        newNoteTicks: view.newNoteTicks,
        labelWidth: (label) => renderer.measureLabel(label),
      }
    }
    // Coordinates are relative to the note area's corner, as the controller expects.
    const pointerInput = (e: PointerEvent | MouseEvent): PointerInput | null => {
      const layout = useViewStore.getState().canvasLayout
      if (!layout) return null
      const rect = canvas.getBoundingClientRect()
      return {
        x: e.clientX - rect.left - layout.noteArea.x,
        y: e.clientY - rect.top - layout.noteArea.y,
        shift: e.shiftKey,
        mod: useUiStore.getState().platform === 'darwin' ? e.metaKey : e.ctrlKey,
        alt: e.altKey,
        button: e.button,
        time: e.timeStamp,
      }
    }
    const setHover = (id: string | null): void => {
      if (id === hoverId) return
      hoverId = id
      loop.invalidate()
    }

    const applyCursor = (): void => {
      host.style.cursor = preview?.refused ? 'not-allowed' : copying ? 'copy' : hoverCursor
    }
    const cursorAt = (p: PointerInput, env: GestureEnv): string => {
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
    const markerAnchor = (target: MarkerTarget, env: GestureEnv): Rect | null => {
      const layout = useViewStore.getState().canvasLayout
      if (!layout) return null
      if (target.kind === 'tab') return inStage(layout, tabRect(env.view, target.tick))
      if (target.kind === 'notch') return inStage(layout, notchRect(env.view, target.tick))
      const label = { ...target, parts: labelParts(env.project, target.tick) }
      return inStage(layout, labelRect(env.view, target.tick, renderer.measureLabel(label)))
    }

    const openMarker = (target: MarkerTarget, env: GestureEnv): void => {
      const anchor = markerAnchor(target, env)
      if (!anchor) return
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
    const setHoverTab = (target: MarkerTarget | null, env: GestureEnv): void => {
      const tab = target?.kind === 'tab' ? target : null
      const measure = tab?.measure ?? null
      if (measure === hoverTab) return
      if (hoverTab !== null) tabHover.leave('tab')
      hoverTab = measure
      loop.invalidate()
      if (!tab) return
      const popover = useUiStore.getState().markerPopover
      if (popover?.kind === 'tab' && popover.measure === tab.measure) {
        tabHover.enter('tab')
        return
      }
      if (popover && popover.kind !== 'tab') return
      // Passing over a tab must not close a drawer that is being used; a click does.
      if (useUiStore.getState().drawer !== null) return
      openMarker(tab, env)
      tabHover.arm()
    }

    // The message's position is in the host's CSS px, and it is set only when its text
    // or position changes (the store ignores equal values).
    const setMessage = (text: string | null, x: number, y: number): void => {
      const store = usePointerMessageStore.getState()
      if (text === null) {
        store.setMessage(null)
        return
      }
      const room = Math.max(0, host.clientWidth - MESSAGE_WIDTH_PX)
      store.setMessage({ text, x: Math.round(Math.min(x, room)), y: Math.round(y) })
    }

    // A hovered tempo notch says what it is, beside it. Its editor says the same.
    let hintTick: number | null = null
    const setHint = (target: MarkerTarget | null, env: GestureEnv | null): void => {
      const layout = useViewStore.getState().canvasLayout
      const open = useUiStore.getState().markerPopover !== null
      const tick = target?.kind === 'notch' && !open ? target.tick : null
      if (tick === hintTick) return
      hintTick = tick
      if (tick === null || !env || !layout) {
        usePointerMessageStore.getState().setMessage(null)
        return
      }
      const r = inStage(layout, notchRect(env.view, tick))
      const hint = notchParts(env.project, tick)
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
      loop.invalidate()
    }

    // A refused edit without a drag: show the message beside the selection, then hide it.
    const showFlash = (): void => {
      window.clearTimeout(flashTimer)
      loop.invalidate()
      const flash = getRefusalFlash()
      const project = useProjectStore.getState().project
      const layout = useViewStore.getState().canvasLayout
      if (!flash || !project || !layout) {
        setMessage(null, 0, 0)
        return
      }
      const selected = messageAnchorIds(useSelectionStore.getState().selection, flash.ids)
      const view = viewParams(useViewStore.getState(), layout)
      let right = -Infinity
      let top = Infinity
      for (const note of project.tracks.flatMap((t) => t.notes)) {
        if (!selected.has(note.id)) continue
        const r = noteRect(view, note)
        right = Math.max(right, r.x + r.width)
        top = Math.min(top, r.y)
      }
      const area = layout.noteArea
      setMessage(
        Number.isFinite(right) ? flash.message : null,
        area.x + right + MESSAGE_OFFSET_PX,
        area.y + top,
      )
      flashTimer = window.setTimeout(
        () => {
          clearRefusalFlash()
          setMessage(null, 0, 0)
        },
        Math.max(0, flash.until - performance.now()),
      )
    }

    const applyDrag = (intent: DragIntent, p: PointerInput): void => {
      const project = useProjectStore.getState().project
      if (!project) return
      const unchanged =
        intent.deltaTick === 0 && (intent.op === 'resize' || intent.deltaPitch === 0)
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
      preview = dragPreview(intent, project, result)
      const area = useViewStore.getState().canvasLayout?.noteArea
      setMessage(
        refusalMessage(project, result, intent.op === 'copy' ? [] : intent.ids),
        p.x + (area?.x ?? 0) + MESSAGE_OFFSET_PX,
        p.y + (area?.y ?? 0) + MESSAGE_OFFSET_PX,
      )
      applyCursor()
      loop.invalidate()
    }

    const apply = (intent: Intent, p: PointerInput, env: GestureEnv): void => {
      const selection = useSelectionStore.getState()
      switch (intent.kind) {
        case 'none':
          return
        case 'marker':
          // A clicked popup stays until Esc or a click outside.
          tabHover.disarm()
          openMarker(intent.target, env)
          return
        case 'drag':
          applyDrag(intent, p)
          return
        case 'place': {
          const track = useProjectStore.getState().project?.tracks[0]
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
            selection.setInsertion(null)
            audition(result.createdIds)
          } else {
            // There was no drag to preview it, so the notes in the way flash (D10).
            flashRefusal(result)
          }
          return
        }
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
          if (intent.done) boxBase = null
          loop.invalidate()
        }
      }
    }

    /** While Split is open, a key on the on-screen keyboard picks the split pitch. */
    const pickSplitKey = (e: PointerEvent): boolean => {
      const ui = useUiStore.getState()
      const view = useViewStore.getState()
      const project = useProjectStore.getState().project
      const layout = view.canvasLayout
      if (!ui.split || !layout || !project) return false
      const rect = canvas.getBoundingClientRect()
      const keys = planKeyboard(viewParams(view, layout), layout)
      const pitch = keyAt(keys, e.clientX - rect.left, e.clientY - rect.top)
      if (pitch === null) return false
      // Keeps focus in the popover, so Enter still applies.
      e.preventDefault()
      ui.setSplitPitch(clampSplitPitch(pitch, project.layout))
      return true
    }

    // Where the last press was. dblclick reports whole pixels only, which can be the
    // next key over from the one pressed.
    let pressedAt: { x: number; y: number } | null = null

    const onPointerDown = (e: PointerEvent): void => {
      // Chromium lets audio start only from a user gesture; this is the first one.
      void startAudio()
      // Only the primary button starts a gesture.
      if (e.button !== 0) return
      const p = pointerInput(e)
      pressedAt = p && { x: p.x, y: p.y }
      const env = gestureEnv()
      if (!p || !env) return
      if (pickSplitKey(e)) return
      // Captured so a drag that leaves the canvas still delivers its moves and release.
      canvas.setPointerCapture(e.pointerId)
      setHint(null, null)
      dragging = true
      useUiStore.getState().setGestureActive(true)
      apply(controller.down(p, env), p, env)
    }
    const onPointerMove = (e: PointerEvent): void => {
      const p = pointerInput(e)
      const env = gestureEnv()
      if (!p || !env) return
      if (dragging) {
        apply(controller.move(p, env), p, env)
        return
      }
      const target = controller.hover(p, env)
      setHover(target?.kind === 'note' ? target.id : null)
      setHoverTab(target?.kind === 'marker' ? target.target : null, env)
      setHint(target?.kind === 'marker' ? target.target : null, env)
      hoverCursor = cursorAt(p, env)
      applyCursor()
    }
    const endGesture = (e: PointerEvent): void => {
      dragging = false
      useUiStore.getState().setGestureActive(false)
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    }
    // Drops the gesture without applying anything; pointercancel and an unusable release.
    const abandonGesture = (e: PointerEvent): void => {
      endGesture(e)
      controller.cancel()
      box = null
      boxBase = null
      copying = false
      applyCursor()
      clearPreview()
      loop.invalidate()
    }
    const onPointerUp = (e: PointerEvent): void => {
      if (!dragging) return
      const p = pointerInput(e)
      const env = gestureEnv()
      if (!p || !env) {
        abandonGesture(e)
        return
      }
      endGesture(e)
      apply(controller.up(p, env), p, env)
    }
    const onPointerCancel = (e: PointerEvent): void => {
      if (dragging) abandonGesture(e)
    }
    const onPointerLeave = (): void => {
      if (dragging) return
      setHover(null)
      setHint(null, null)
      if (hoverTab !== null) {
        hoverTab = null
        tabHover.leave('tab')
        loop.invalidate()
      }
      hoverCursor = ''
      applyCursor()
    }
    const onDoubleClick = (e: MouseEvent): void => {
      const event = pointerInput(e)
      const env = gestureEnv()
      if (!event || !env) return
      const p = { ...event, ...pressedAt }
      apply(controller.doubleClick(p, env), p, env)
    }

    // For e2e tests, which can't see inside the canvas.
    const syncAttributes = (): void => {
      const view = useViewStore.getState()
      host.dataset['orientation'] = view.orientation
      host.dataset['audioStatus'] = useAudioStore.getState().status
      host.dataset['zoom'] = String(view.pxPerTick)
      // The visible change labels as text, joined with " | ".
      const shownProject = useProjectStore.getState().project
      const layout = view.canvasLayout
      host.dataset['markerLabels'] =
        shownProject && layout
          ? planMarkers(shownProject, visibleTickRange(viewParams(view, layout)))
              .labels.map((l) => labelText(l.parts))
              .join(' | ')
          : ''
      host.dataset['scroll'] = String(view.scrollTick)
      const area = view.canvasLayout?.noteArea
      if (area) host.dataset['noteArea'] = [area.x, area.y, area.width, area.height].join(',')
      const spot = shownInsertion(useSelectionStore.getState())
      host.dataset['insertion'] = spot ? `${String(spot.tick)},${String(spot.pitch)}` : ''
      host.dataset['layout'] = String(useProjectStore.getState().project?.layout ?? '')
      host.dataset['noteCount'] = String(
        useProjectStore.getState().project?.tracks[0]?.notes.length ?? 0,
      )
      host.dataset['selectionCount'] = String(useSelectionStore.getState().selection.length)
      const notes = useProjectStore.getState().project?.tracks[0]?.notes ?? []
      host.dataset['notePitches'] = notes.map((n) => n.pitch).join(',')
      // The earliest selected note's start and pitch.
      const chosen = new Set(useSelectionStore.getState().selection)
      // The selection's shared hand, for tests: left, right, unassigned, mixed or none.
      const hands = new Set(
        notes.filter((n) => chosen.has(n.id)).map((n) => n.hand ?? 'unassigned'),
      )
      host.dataset['selectionHand'] =
        hands.size === 0 ? 'none' : hands.size > 1 ? 'mixed' : ([...hands][0] ?? 'none')
      const earliest = notes
        .filter((n) => chosen.has(n.id))
        .reduce<(typeof notes)[number] | undefined>(
          (a, n) => (!a || n.startTick < a.startTick ? n : a),
          undefined,
        )
      host.dataset['selectionStart'] = earliest ? String(earliest.startTick) : ''
      host.dataset['selectionPitch'] = earliest ? String(earliest.pitch) : ''
    }

    const measure = (): void => {
      const size = { width: canvas.clientWidth, height: canvas.clientHeight }
      renderer.resize(size, dpr)
      useViewStore.getState().setCanvasSize(size)
      // Drawn now, not next frame: a resized canvas is blank until redrawn, and the
      // observer runs just before paint.
      draw()
    }

    // A media query matches one ratio only, so it is replaced each time the ratio
    // changes (dragging the window to a display with other scaling).
    let dprQuery: MediaQueryList | null = null
    const onDprChange = (): void => {
      dpr = window.devicePixelRatio
      watchDpr()
      measure()
    }
    function watchDpr(): void {
      dprQuery?.removeEventListener('change', onDprChange)
      dprQuery = window.matchMedia(`(resolution: ${String(window.devicePixelRatio)}dppx)`)
      dprQuery.addEventListener('change', onDprChange)
    }

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const view = useViewStore.getState()
      const action = wheelAction(
        {
          deltaX: e.deltaX,
          deltaY: e.deltaY,
          deltaMode: e.deltaMode === 1 ? 1 : e.deltaMode === 2 ? 2 : 0,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
        },
        view.orientation,
        canvas.clientHeight,
      )
      if (action.kind === 'zoom') {
        const layout = view.canvasLayout
        if (!layout) return
        const rect = canvas.getBoundingClientRect()
        const area = layout.noteArea
        // Anchor at the pointer, measured from the time axis's origin edge.
        const anchor =
          view.orientation === 'falling'
            ? area.y + area.height - (e.clientY - rect.top)
            : e.clientX - rect.left - area.x
        view.zoomBy(action.factor, anchor)
        return
      }
      if (action.timePx !== 0) view.scrollTime(action.timePx)
      if (action.pitchPx !== 0) view.scrollPitch(action.pitchPx)
    }

    const resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(canvas)
    watchDpr()
    host.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerCancel)
    canvas.addEventListener('pointerleave', onPointerLeave)
    canvas.addEventListener('dblclick', onDoubleClick)
    const redraw = (): void => {
      syncAttributes()
      loop.invalidate()
    }
    const offProject = useProjectStore.subscribe(redraw)
    const offSelection = useSelectionStore.subscribe(redraw)
    const offTheme = useThemeStore.subscribe(loop.invalidate)
    const offSettings = useSettingsStore.subscribe(loop.invalidate)
    const offView = useViewStore.subscribe(redraw)
    const offFlash = subscribeRefusalFlash(showFlash)
    const offAudio = useAudioStore.subscribe(syncAttributes)
    // The split preview follows the popover's pitch.
    // So does the lit tab of an open tab popup.
    const offSplit = useUiStore.subscribe((ui, prev) => {
      if (ui.split !== prev.split || ui.markerPopover !== prev.markerPopover) loop.invalidate()
    })
    // A marker popover is placed once, at open; it doesn't follow the canvas (call),
    // so anything that moves the canvas closes it.
    const offViewMoves = useViewStore.subscribe((s, prev) => {
      const moved =
        s.scrollTick !== prev.scrollTick ||
        s.pxPerTick !== prev.pxPerTick ||
        s.pitchScrollPx !== prev.pitchScrollPx ||
        s.orientation !== prev.orientation ||
        s.canvasSize !== prev.canvasSize
      if (moved) setHint(null, null)
      if (moved && useUiStore.getState().markerPopover) {
        useUiStore.getState().closeMarkerPopover()
      }
    })
    // A key press is a user gesture too, and may come before any click.
    const onKeyDown = (): void => {
      void startAudio()
    }
    window.addEventListener('keydown', onKeyDown, { capture: true })
    syncAttributes()
    measure()
    // Measure numbers are drawn in Manrope, which may still be loading.
    void document.fonts.ready.then(loop.invalidate)

    return () => {
      loop.stop()
      window.clearTimeout(flashTimer)
      resizeObserver.disconnect()
      dprQuery?.removeEventListener('change', onDprChange)
      host.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerCancel)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('dblclick', onDoubleClick)
      offSplit()
      offViewMoves()
      offSettings()
      offProject()
      offSelection()
      offTheme()
      offView()
      offFlash()
      offAudio()
      window.removeEventListener('keydown', onKeyDown, { capture: true })
      clearRefusalFlash()
      usePointerMessageStore.getState().setMessage(null)
      useUiStore.getState().setGestureActive(false)
      renderer.dispose()
    }
  }, [])

  return (
    <div ref={hostRef} className={styles.host} data-testid="editor-canvas">
      <canvas ref={canvasRef} className={styles.canvas} />
      <PointerMessage />
    </div>
  )
}

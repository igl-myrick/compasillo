// The note canvas. React mounts it once; after that the stores drive drawing through
// the draw loop, so scrolling and zooming never re-render React.
import { useEffect, useRef } from 'react'
import { DEFAULT_VELOCITY } from '@shared/constants'
import { addNotes } from '../../model/commands/notes'
import { createCanvas2DRenderer } from '../../render/canvas2d/canvas2d-renderer'
import { createDrawLoop } from '../../render/draw-loop'
import type { EditorOverlay } from '../../render/overlay'
import type { Rect } from '../../render/transform'
import { viewParams } from '../../render/viewport'
import { wheelAction } from '../../render/wheel'
import { ACTIVE_HAND, performEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { useThemeStore } from '../../state/theme-store'
import { useViewStore } from '../../state/view-store'
import {
  createGestureController,
  type GestureEnv,
  type Intent,
  type PointerInput,
} from './gestures'
import styles from './EditorCanvas.module.css'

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
    let box: Rect | null = null
    // The selection when a box drag began, for shift-drag to add to.
    let boxBase: readonly string[] | null = null
    let dragging = false
    // Rebuilt only when the selection changes, so a frame allocates nothing.
    let selectionSet: { source: readonly string[]; set: ReadonlySet<string> } = {
      source: [],
      set: new Set(),
    }
    const overlay = (): EditorOverlay => {
      const { selection, insertion } = useSelectionStore.getState()
      if (selectionSet.source !== selection) {
        selectionSet = { source: selection, set: new Set(selection) }
      }
      return { selection: selectionSet.set, hoverId, box, insertion }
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
        theme: useThemeStore.getState().theme,
        overlay: overlay(),
        view: viewParams(view, layout),
      })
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
    const apply = (intent: Intent): void => {
      const selection = useSelectionStore.getState()
      switch (intent.kind) {
        case 'none':
          return
        case 'place': {
          const track = useProjectStore.getState().project?.tracks[0]
          if (!track) return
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
                  hand: ACTIVE_HAND,
                },
              ],
            },
            'created',
          )
          // A refused placement changes nothing; showing the conflict comes later.
          if (result.ok) selection.setInsertion(null)
          return
        }
        case 'select':
          selection.setSelection(intent.ids)
          return
        case 'insertion':
          selection.setInsertion({ tick: intent.tick, pitch: intent.pitch })
          selection.setSelection([])
          return
        case 'box': {
          if (boxBase === null) {
            boxBase = selection.selection
            selection.setInsertion(null)
          }
          const ids = intent.additive ? [...new Set([...boxBase, ...intent.ids])] : intent.ids
          selection.setSelection(ids)
          box = intent.done ? null : intent.rect
          if (intent.done) boxBase = null
          loop.invalidate()
        }
      }
    }

    const onPointerDown = (e: PointerEvent): void => {
      const p = pointerInput(e)
      const env = gestureEnv()
      if (!p || !env) return
      // Captured so a drag that leaves the canvas still delivers its moves and release.
      canvas.setPointerCapture(e.pointerId)
      dragging = true
      apply(controller.down(p, env))
    }
    const onPointerMove = (e: PointerEvent): void => {
      const p = pointerInput(e)
      const env = gestureEnv()
      if (!p || !env) return
      if (dragging) apply(controller.move(p, env))
      else setHover(controller.hover(p, env))
    }
    const onPointerUp = (e: PointerEvent): void => {
      if (!dragging) return
      dragging = false
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
      const p = pointerInput(e)
      const env = gestureEnv()
      if (!p || !env) return
      apply(controller.up(p, env))
    }
    const onPointerLeave = (): void => {
      if (!dragging) setHover(null)
    }
    const onDoubleClick = (e: MouseEvent): void => {
      const p = pointerInput(e)
      const env = gestureEnv()
      if (!p || !env) return
      apply(controller.doubleClick(p, env))
    }

    // For e2e tests, which can't see inside the canvas.
    const syncAttributes = (): void => {
      const view = useViewStore.getState()
      host.dataset['orientation'] = view.orientation
      host.dataset['zoom'] = String(view.pxPerTick)
      host.dataset['scroll'] = String(view.scrollTick)
      const area = view.canvasLayout?.noteArea
      if (area) host.dataset['noteArea'] = [area.x, area.y, area.width, area.height].join(',')
      host.dataset['noteCount'] = String(
        useProjectStore.getState().project?.tracks[0]?.notes.length ?? 0,
      )
      host.dataset['selectionCount'] = String(useSelectionStore.getState().selection.length)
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
    canvas.addEventListener('pointercancel', onPointerUp)
    canvas.addEventListener('pointerleave', onPointerLeave)
    canvas.addEventListener('dblclick', onDoubleClick)
    const redraw = (): void => {
      syncAttributes()
      loop.invalidate()
    }
    const offProject = useProjectStore.subscribe(redraw)
    const offSelection = useSelectionStore.subscribe(redraw)
    const offTheme = useThemeStore.subscribe(loop.invalidate)
    const offView = useViewStore.subscribe(redraw)
    syncAttributes()
    measure()
    // Measure numbers are drawn in Manrope, which may still be loading.
    void document.fonts.ready.then(loop.invalidate)

    return () => {
      loop.stop()
      resizeObserver.disconnect()
      dprQuery?.removeEventListener('change', onDprChange)
      host.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('dblclick', onDoubleClick)
      offProject()
      offSelection()
      offTheme()
      offView()
      renderer.dispose()
    }
  }, [])

  return (
    <div ref={hostRef} className={styles.host} data-testid="editor-canvas">
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  )
}

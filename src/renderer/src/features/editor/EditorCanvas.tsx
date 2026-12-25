// The note canvas. React mounts it once; after that the stores drive drawing through
// the draw loop, so scrolling and zooming never re-render React.
import { useEffect, useRef } from 'react'
import { createCanvas2DRenderer } from '../../render/canvas2d/canvas2d-renderer'
import { createDrawLoop } from '../../render/draw-loop'
import { labelText, planMarkers } from '../../render/markers'
import { visibleTickRange } from '../../render/transform'
import { viewParams } from '../../render/viewport'
import { wheelAction } from '../../render/wheel'
import { startAudio, useAudioStore } from '../../state/audio'
import { useProjectStore } from '../../state/project-store'
import { shownInsertion, useSelectionStore } from '../../state/selection-store'
import { useSettingsStore } from '../../state/settings-store'
import { useThemeStore } from '../../state/theme-store'
import { useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import type { PointerInput } from './gestures'
import { createPointerSession } from './pointer-session'
import { PointerMessage } from './PointerMessage'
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

    const draw = (): void => {
      const project = useProjectStore.getState().project
      const view = useViewStore.getState()
      const layout = view.canvasLayout
      if (!project || !layout) return
      const overlay = session.overlay()
      renderer.draw({
        project,
        layout,
        grid: view.grid,
        newNoteTicks: view.newNoteTicks,
        theme: useThemeStore.getState().theme,
        overlay,
        view: viewParams(view, layout),
        handBars: useSettingsStore.getState().handSideBars,
      })
      // A flash ends by the clock, not by any store change, so keep drawing until then.
      if (overlay.flash && performance.now() < overlay.flash.until) loop.invalidate()
    }
    const loop = createDrawLoop({ draw })

    const session = createPointerSession({
      labelWidth: (label) => renderer.measureLabel(label),
      width: () => host.clientWidth,
      invalidate: loop.invalidate,
      setCursor: (cursor) => {
        host.style.cursor = cursor
      },
    })

    const pointerInput = (e: PointerEvent | MouseEvent): PointerInput => {
      const rect = canvas.getBoundingClientRect()
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        shift: e.shiftKey,
        mod: useUiStore.getState().platform === 'darwin' ? e.metaKey : e.ctrlKey,
        alt: e.altKey,
        button: e.button,
        time: e.timeStamp,
      }
    }
    const onPointerDown = (e: PointerEvent): void => {
      // Chromium lets audio start only from a user gesture; this is the first one.
      void startAudio()
      const taken = session.down(pointerInput(e))
      // Captured so a drag that leaves the canvas still delivers its moves and release;
      // the browser lets go of it after the release.
      if (taken === 'gesture') canvas.setPointerCapture(e.pointerId)
      // Keeps focus in the split popover, so Enter still applies.
      if (taken === 'split-key') e.preventDefault()
    }
    const onPointerMove = (e: PointerEvent): void => {
      session.move(pointerInput(e))
    }
    const onPointerUp = (e: PointerEvent): void => {
      session.up(pointerInput(e))
    }
    const onDoubleClick = (e: MouseEvent): void => {
      session.doubleClick(pointerInput(e))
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
    canvas.addEventListener('pointercancel', session.cancel)
    canvas.addEventListener('pointerleave', session.leave)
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
    const offAudio = useAudioStore.subscribe(syncAttributes)
    // The split preview follows the popover's pitch.
    // So does the lit tab of an open tab popup.
    const offSplit = useUiStore.subscribe((ui, prev) => {
      if (ui.split !== prev.split || ui.markerPopover !== prev.markerPopover) loop.invalidate()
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
      resizeObserver.disconnect()
      dprQuery?.removeEventListener('change', onDprChange)
      host.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', session.cancel)
      canvas.removeEventListener('pointerleave', session.leave)
      canvas.removeEventListener('dblclick', onDoubleClick)
      offSplit()
      offSettings()
      offProject()
      offSelection()
      offTheme()
      offView()
      offAudio()
      window.removeEventListener('keydown', onKeyDown, { capture: true })
      session.dispose()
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

// The note canvas. React mounts it once; after that the stores drive drawing through
// the draw loop, so scrolling and zooming never re-render React.
import { useEffect, useRef } from 'react'
import { createCanvasSurface, type CanvasSurface } from '../../render/canvas-surface'
import { labelText, planMarkers } from '../../render/markers'
import type { Renderer } from '../../render/renderer'
import { visibleTickRange } from '../../render/transform'
import { viewParams } from '../../render/viewport'
import { wheelAction } from '../../render/wheel'
import { playInput, startAudio, useAudioStore } from '../../state/audio'
import { liveView, settleView, stopFollowing } from '../../state/follow'
import { playback, usePlaybackStore } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { shownInsertion, useSelectionStore } from '../../state/selection-store'
import { useSettingsStore } from '../../state/settings-store'
import { useThemeStore } from '../../state/theme-store'
import { useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import type { PointerInput } from './gestures'
import { createKeyboardInput } from './keyboard-input'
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
    // Null only while the surface draws its first frame.
    let surface: CanvasSurface | null = null
    const invalidate = (): void => {
      surface?.invalidate()
    }

    const draw = (renderer: Renderer, frameTime: number): void => {
      const project = useProjectStore.getState().project
      const view = useViewStore.getState()
      const layout = view.canvasLayout
      if (!project || !layout) return
      const overlay = session.overlay(frameTime)
      renderer.draw({
        project,
        layout,
        grid: view.grid,
        newNoteTicks: view.newNoteTicks,
        theme: useThemeStore.getState().theme,
        overlay,
        view: viewParams(liveView(frameTime), layout),
        handBars: useSettingsStore.getState().handSideBars,
        playheadTick: playback.positionTick(frameTime),
      })
      // A flash ends by the clock, not by any store change, so keep drawing until then.
      if (overlay.flash && performance.now() < overlay.flash.until) invalidate()
    }

    const keys = createKeyboardInput()
    const offKeySound = playInput(keys)
    // For e2e tests.
    const offKeyAttribute = keys.subscribe({
      noteOn: (pitch) => {
        host.dataset['heldKey'] = String(pitch)
      },
      noteOff: () => {
        host.dataset['heldKey'] = ''
      },
    })
    const session = createPointerSession({
      keys,
      labelWidth: (label) => surface?.renderer.measureLabel(label) ?? 0,
      width: () => host.clientWidth,
      invalidate,
      playback,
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
      // Kept up to date on seeks, starts and stops, not while playing.
      host.dataset['playhead'] = String(playback.positionTick())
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
        settleView()
        view.zoomBy(action.factor, anchor)
        return
      }
      if (action.timePx !== 0) {
        stopFollowing()
        view.scrollTime(action.timePx)
      }
      if (action.pitchPx !== 0) view.scrollPitch(action.pitchPx)
    }

    surface = createCanvasSurface(canvas, {
      draw,
      onResize: (size) => {
        useViewStore.getState().setCanvasSize(size)
      },
    })
    host.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', session.cancel)
    canvas.addEventListener('lostpointercapture', session.releaseKey)
    window.addEventListener('blur', session.releaseKey)
    canvas.addEventListener('pointerleave', session.leave)
    canvas.addEventListener('dblclick', onDoubleClick)
    const redraw = (): void => {
      syncAttributes()
      invalidate()
    }
    const offProject = useProjectStore.subscribe(redraw)
    const offSelection = useSelectionStore.subscribe(redraw)
    const offTheme = useThemeStore.subscribe(invalidate)
    const offSettings = useSettingsStore.subscribe(invalidate)
    const offView = useViewStore.subscribe(redraw)
    const offPlayback = playback.subscribe(redraw)
    const drawWhilePlaying = (): void => {
      surface.setContinuous(usePlaybackStore.getState().status === 'playing')
    }
    const offStatus = usePlaybackStore.subscribe(drawWhilePlaying)
    drawWhilePlaying()
    const offAudio = useAudioStore.subscribe(syncAttributes)
    // The split preview follows the popover's pitch.
    // So does the lit tab of an open tab popup.
    const offSplit = useUiStore.subscribe((ui, prev) => {
      if (ui.panel !== prev.panel) invalidate()
    })
    // A key press is a user gesture too, and may come before any click.
    const onKeyDown = (): void => {
      void startAudio()
    }
    window.addEventListener('keydown', onKeyDown, { capture: true })
    syncAttributes()

    return () => {
      surface.dispose()
      host.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', session.cancel)
      canvas.removeEventListener('lostpointercapture', session.releaseKey)
      window.removeEventListener('blur', session.releaseKey)
      canvas.removeEventListener('pointerleave', session.leave)
      canvas.removeEventListener('dblclick', onDoubleClick)
      offSplit()
      offSettings()
      offProject()
      offSelection()
      offTheme()
      offView()
      offAudio()
      offPlayback()
      offStatus()
      window.removeEventListener('keydown', onKeyDown, { capture: true })
      session.dispose()
      offKeyAttribute()
      offKeySound()
    }
  }, [])

  return (
    <div ref={hostRef} className={styles.host} data-testid="editor-canvas">
      <canvas ref={canvasRef} className={styles.canvas} />
      <PointerMessage />
    </div>
  )
}

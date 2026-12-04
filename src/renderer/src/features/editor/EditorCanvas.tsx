// The note canvas. React mounts it once; after that the stores drive drawing through
// the draw loop, so scrolling and zooming never re-render React.
import { useEffect, useRef } from 'react'
import { createCanvas2DRenderer } from '../../render/canvas2d/canvas2d-renderer'
import { createDrawLoop } from '../../render/draw-loop'
import { EMPTY_OVERLAY } from '../../render/overlay'
import { viewParams } from '../../render/viewport'
import { wheelAction } from '../../render/wheel'
import { useProjectStore } from '../../state/project-store'
import { useThemeStore } from '../../state/theme-store'
import { useViewStore } from '../../state/view-store'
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
      renderer.draw({
        project,
        layout,
        grid: view.grid,
        theme: useThemeStore.getState().theme,
        overlay: EMPTY_OVERLAY,
        view: viewParams(view, layout),
      })
    }
    const loop = createDrawLoop({ draw })

    // For e2e tests, which can't see inside the canvas.
    const syncAttributes = (): void => {
      const view = useViewStore.getState()
      host.dataset['orientation'] = view.orientation
      host.dataset['zoom'] = String(view.pxPerTick)
      host.dataset['scroll'] = String(view.scrollTick)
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
        const box = canvas.getBoundingClientRect()
        const area = layout.noteArea
        // Anchor at the pointer, measured from the time axis's origin edge.
        const anchor =
          view.orientation === 'falling'
            ? area.y + area.height - (e.clientY - box.top)
            : e.clientX - box.left - area.x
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
    const offProject = useProjectStore.subscribe(loop.invalidate)
    const offTheme = useThemeStore.subscribe(loop.invalidate)
    const offView = useViewStore.subscribe(() => {
      syncAttributes()
      loop.invalidate()
    })
    syncAttributes()
    measure()
    // Measure numbers are drawn in Manrope, which may still be loading.
    void document.fonts.ready.then(loop.invalidate)

    return () => {
      loop.stop()
      resizeObserver.disconnect()
      dprQuery?.removeEventListener('change', onDprChange)
      host.removeEventListener('wheel', onWheel)
      offProject()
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

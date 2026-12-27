// The canvas itself, shared by the Editor and Showcase: its size, display scaling and
// draw loop. Each screen gives it its own frame to draw.
import { createCanvas2DRenderer } from './canvas2d/canvas2d-renderer'
import { createDrawLoop } from './draw-loop'
import type { Renderer } from './renderer'

export type CanvasSurface = {
  renderer: Renderer
  /** Draw on the next frame. */
  invalidate: () => void
  /** Draw every frame, for playback. */
  setContinuous: (on: boolean) => void
  dispose: () => void
}

/** Measures and draws once before it returns. */
export const createCanvasSurface = (
  canvas: HTMLCanvasElement,
  options: {
    draw: (renderer: Renderer, frameTime: number) => void
    onResize: (size: { width: number; height: number }) => void
  },
): CanvasSurface => {
  const renderer = createCanvas2DRenderer(canvas)
  const loop = createDrawLoop({
    draw: (time) => {
      options.draw(renderer, time)
    },
  })
  let disposed = false

  const measure = (): void => {
    const size = { width: canvas.clientWidth, height: canvas.clientHeight }
    renderer.resize(size, window.devicePixelRatio)
    options.onResize(size)
    // Drawn now, not next frame: a resized canvas is blank until redrawn, and the
    // observer runs just before paint.
    options.draw(renderer, performance.now())
  }

  // A media query matches one ratio only, so it is replaced each time the ratio
  // changes (dragging the window to a display with other scaling).
  let dprQuery: MediaQueryList | null = null
  const onDprChange = (): void => {
    watchDpr()
    measure()
  }
  function watchDpr(): void {
    dprQuery?.removeEventListener('change', onDprChange)
    dprQuery = window.matchMedia(`(resolution: ${String(window.devicePixelRatio)}dppx)`)
    dprQuery.addEventListener('change', onDprChange)
  }

  const resizeObserver = new ResizeObserver(measure)
  resizeObserver.observe(canvas)
  watchDpr()
  measure()
  // Text is drawn in Manrope, which may still be loading.
  void document.fonts.ready.then(() => {
    if (!disposed) loop.invalidate()
  })

  return {
    renderer,
    invalidate: loop.invalidate,
    setContinuous: loop.setContinuous,
    dispose: () => {
      disposed = true
      loop.stop()
      resizeObserver.disconnect()
      dprQuery?.removeEventListener('change', onDprChange)
      renderer.dispose()
    },
  }
}

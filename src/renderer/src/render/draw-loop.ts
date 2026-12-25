// Draws on the next animation frame after something changed, so an idle editor costs
// nothing, or on every frame while continuous (playback).
type DrawLoopOptions = {
  /** Gets the animation frame's time, which is steadier than the clock at the call. */
  draw: (frameTime: number) => void
  requestFrame?: (cb: (time: number) => void) => number
  cancelFrame?: (handle: number) => void
}

export type DrawLoop = {
  invalidate: () => void
  setContinuous: (on: boolean) => void
  stop: () => void
}

export const createDrawLoop = ({
  draw,
  requestFrame = (cb) => requestAnimationFrame(cb),
  cancelFrame = (h) => {
    cancelAnimationFrame(h)
  },
}: DrawLoopOptions): DrawLoop => {
  let pending: number | null = null
  let continuous = false
  let stopped = false
  const invalidate = (): void => {
    if (stopped || pending !== null) return
    pending = requestFrame((time) => {
      pending = null
      // Asked for first, so an error in one frame doesn't end playback's drawing.
      if (continuous) invalidate()
      draw(time)
    })
  }
  return {
    invalidate,
    setContinuous: (on) => {
      continuous = on
      if (on) invalidate()
    },
    stop: () => {
      stopped = true
      if (pending !== null) cancelFrame(pending)
      pending = null
    },
  }
}

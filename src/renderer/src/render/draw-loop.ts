// Draws on the next animation frame after something changed, and never otherwise,
// so an idle editor costs nothing. Slice 6 adds continuous drawing during playback.
type DrawLoopOptions = {
  draw: () => void
  requestFrame?: (cb: () => void) => number
  cancelFrame?: (handle: number) => void
}

export const createDrawLoop = ({
  draw,
  requestFrame = (cb) => requestAnimationFrame(cb),
  cancelFrame = (h) => {
    cancelAnimationFrame(h)
  },
}: DrawLoopOptions): { invalidate: () => void; stop: () => void } => {
  let pending: number | null = null
  let stopped = false
  return {
    invalidate: () => {
      if (stopped || pending !== null) return
      pending = requestFrame(() => {
        pending = null
        draw()
      })
    },
    stop: () => {
      stopped = true
      if (pending !== null) cancelFrame(pending)
      pending = null
    },
  }
}

import { describe, expect, it, vi } from 'vitest'
import { createDrawLoop } from './draw-loop'

const fakeFrames = () => {
  const queue = new Map<number, () => void>()
  let next = 1
  return {
    requestFrame: (cb: () => void) => {
      const h = next++
      queue.set(h, cb)
      return h
    },
    cancelFrame: (h: number) => {
      queue.delete(h)
    },
    flush: () => {
      const cbs = [...queue.values()]
      queue.clear()
      for (const cb of cbs) cb()
    },
    pending: () => queue.size,
  }
}

describe('createDrawLoop', () => {
  it('draws once per frame however often it is invalidated', () => {
    const frames = fakeFrames()
    const draw = vi.fn()
    const loop = createDrawLoop({ draw, ...frames })
    loop.invalidate()
    loop.invalidate()
    frames.flush()
    expect(draw).toHaveBeenCalledTimes(1)
  })

  it('never draws without an invalidate', () => {
    const frames = fakeFrames()
    const draw = vi.fn()
    createDrawLoop({ draw, ...frames })
    frames.flush()
    expect(draw).not.toHaveBeenCalled()
  })

  it('cancels a pending frame when stopped, and ignores later invalidates', () => {
    const frames = fakeFrames()
    const draw = vi.fn()
    const loop = createDrawLoop({ draw, ...frames })
    loop.invalidate()
    loop.stop()
    expect(frames.pending()).toBe(0)
    loop.invalidate()
    frames.flush()
    expect(draw).not.toHaveBeenCalled()
  })
})

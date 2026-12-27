import { describe, expect, it, vi } from 'vitest'
import { createDrawLoop } from './draw-loop'

const fakeFrames = () => {
  const queue = new Map<number, (time: number) => void>()
  let next = 1
  return {
    requestFrame: (cb: (time: number) => void) => {
      const h = next++
      queue.set(h, cb)
      return h
    },
    cancelFrame: (h: number) => {
      queue.delete(h)
    },
    flush: (time = 0) => {
      const cbs = [...queue.values()]
      queue.clear()
      for (const cb of cbs) cb(time)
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

  it('draws every frame with its time while continuous, then only when invalidated', () => {
    const frames = fakeFrames()
    const draw = vi.fn()
    const loop = createDrawLoop({ draw, ...frames })
    loop.setContinuous(true)
    frames.flush(16)
    frames.flush(33)
    expect(draw.mock.calls).toEqual([[16], [33]])
    loop.setContinuous(false)
    frames.flush(50)
    frames.flush(66)
    const settled = draw.mock.calls.length
    loop.invalidate()
    frames.flush(83)
    frames.flush(100)
    expect(draw).toHaveBeenCalledTimes(settled + 1)
  })

  it('stops a continuous loop, even from inside its own draw', () => {
    const frames = fakeFrames()
    const loop = createDrawLoop({
      draw: () => {
        loop.stop()
      },
      ...frames,
    })
    loop.setContinuous(true)
    frames.flush(16)
    expect(frames.pending()).toBe(0)
  })
})

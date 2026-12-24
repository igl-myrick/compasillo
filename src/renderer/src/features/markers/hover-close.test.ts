import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHoverClose, HOVER_CLOSE_MS } from './hover-close'

describe('hover close', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('closes once the pointer has left the tab and not reached the popup', () => {
    const close = vi.fn()
    const h = createHoverClose(close)
    h.arm()
    h.leave('tab')
    vi.advanceTimersByTime(HOVER_CLOSE_MS - 1)
    expect(close).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(close).toHaveBeenCalledOnce()
  })

  it('stays open while the pointer crosses from the tab to the popup', () => {
    const close = vi.fn()
    const h = createHoverClose(close)
    h.arm()
    h.leave('tab')
    vi.advanceTimersByTime(100)
    h.enter('popup')
    vi.advanceTimersByTime(1000)
    expect(close).not.toHaveBeenCalled()
    h.leave('popup')
    vi.advanceTimersByTime(HOVER_CLOSE_MS)
    expect(close).toHaveBeenCalledOnce()
  })

  it('never closes a popup that was clicked open', () => {
    const close = vi.fn()
    const h = createHoverClose(close)
    h.arm()
    h.disarm()
    h.leave('tab')
    vi.advanceTimersByTime(1000)
    expect(close).not.toHaveBeenCalled()
  })
})

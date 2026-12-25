import { beforeEach, describe, expect, it } from 'vitest'
import { createControlsVisibility, HIDE_AFTER_MS } from './controls-visibility'

let now: number
let timers: { at: number; cb: () => void }[]
let shown: boolean[]
let controls: ReturnType<typeof createControlsVisibility>

const advance = (ms: number): void => {
  now += ms
  const due = timers.filter((t) => t.at <= now)
  timers = timers.filter((t) => t.at > now)
  for (const t of due) t.cb()
}

beforeEach(() => {
  now = 0
  timers = []
  shown = []
  controls = createControlsVisibility({
    setTimer: (cb, ms) => {
      const timer = { at: now + ms, cb }
      timers.push(timer)
      return () => {
        timers = timers.filter((t) => t !== timer)
      }
    },
    onChange: (visible) => {
      shown.push(visible)
    },
  })
})

describe('the Showcase controls', () => {
  it('show at first and hide after 2 s', () => {
    expect(controls.visible).toBe(true)
    advance(HIDE_AFTER_MS - 1)
    expect(controls.visible).toBe(true)
    advance(1)
    expect(controls.visible).toBe(false)
    expect(shown).toEqual([false])
  })

  it('come back on movement, for 2 s from the last one', () => {
    advance(HIDE_AFTER_MS)
    controls.moved()
    expect(controls.visible).toBe(true)
    advance(1500)
    controls.moved()
    advance(1500)
    expect(controls.visible).toBe(true)
    advance(500)
    expect(controls.visible).toBe(false)
    expect(shown).toEqual([false, true, false])
  })

  it('hide at once when playback starts, and show when it stops', () => {
    controls.playbackStarted()
    expect(controls.visible).toBe(false)
    controls.playbackStopped()
    expect(controls.visible).toBe(true)
    advance(HIDE_AFTER_MS)
    expect(controls.visible).toBe(false)
  })

  it('stay while the keyboard is on one of them', () => {
    advance(HIDE_AFTER_MS)
    controls.focusChanged(true)
    expect(controls.visible).toBe(true)
    controls.playbackStarted()
    advance(HIDE_AFTER_MS * 2)
    expect(controls.visible).toBe(true)
    controls.focusChanged(false)
    advance(HIDE_AFTER_MS)
    expect(controls.visible).toBe(false)
  })

  it('leave no timer behind', () => {
    controls.moved()
    controls.dispose()
    expect(timers).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { noteRect, type Orientation, type Rect } from '../../render/transform'
import { layoutCanvas, viewParams } from '../../render/viewport'
import { stripAnchor } from './strip-position'

const STRIP = { width: 200, height: 40 }
const PX_PER_TICK = 0.1

const setup = (orientation: Orientation) => {
  const layout = layoutCanvas(orientation, { width: 1000, height: 700 }, { low: 21, high: 108 })
  const view = viewParams(
    { orientation, pxPerTick: PX_PER_TICK, scrollTick: 0, pitchScrollPx: 0 },
    layout,
  )
  const area = { width: view.viewport.width, height: view.viewport.height }
  const timeExtent = orientation === 'falling' ? area.height : area.width
  const rect = (startTick: number, pitch = 30): Rect =>
    noteRect(view, { startTick, durationTicks: 480, pitch })
  // A note whose later edge is the last visible moment.
  const lastTick = timeExtent / PX_PER_TICK - 480
  return { view, area, rect, lastTick }
}

describe('stripAnchor', () => {
  it('sits above the selection in the falling view', () => {
    const { view, area, rect } = setup('falling')
    const rects = [rect(1000), rect(2000, 40)]
    const topmost = Math.min(...rects.map((r) => r.y))
    const { y } = stripAnchor(view, rects, STRIP, area)
    expect(y + STRIP.height).toBeLessThanOrEqual(topmost)
  })

  it('sits right of the selection in the piano roll', () => {
    const { view, area, rect } = setup('roll')
    const rects = [rect(1000), rect(2000, 32)]
    const rightmost = Math.max(...rects.map((r) => r.x + r.width))
    const { x } = stripAnchor(view, rects, STRIP, area)
    expect(x).toBeGreaterThanOrEqual(rightmost)
  })

  it('flips below when there is no room above', () => {
    const { view, area, rect, lastTick } = setup('falling')
    const rects = [rect(lastTick)]
    const { y } = stripAnchor(view, rects, STRIP, area)
    expect(y).toBeGreaterThanOrEqual(Math.max(...rects.map((r) => r.y + r.height)))
    expect(y + STRIP.height).toBeLessThanOrEqual(area.height)
  })

  it('flips left when there is no room to the right', () => {
    const { view, area, rect, lastTick } = setup('roll')
    const rects = [rect(lastTick)]
    const { x } = stripAnchor(view, rects, STRIP, area)
    expect(x + STRIP.width).toBeLessThanOrEqual(Math.min(...rects.map((r) => r.x)))
  })

  it('stays inside the area across the other axis', () => {
    const { view, area, rect } = setup('falling')
    const { x } = stripAnchor(view, [rect(1000, 21)], STRIP, area)
    expect(x).toBeGreaterThanOrEqual(0)
    expect(x + STRIP.width).toBeLessThanOrEqual(area.width)
  })

  it('falls back to the later side, over the selection, when neither side fits', () => {
    const { view, area, rect } = setup('falling')
    // A selection spanning nearly the whole height leaves no room on either side.
    const rects = [rect(0), rect(Math.floor(area.height / PX_PER_TICK) - 480)]
    const { y } = stripAnchor(view, rects, STRIP, area)
    const topmost = Math.min(...rects.map((r) => r.y))
    expect(y).toBe(Math.max(0, topmost - 8 - STRIP.height))
  })
})

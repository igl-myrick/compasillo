import { describe, expect, it } from 'vitest'
import { uniformPitchAxis } from './pitch-axis'
import { onPlayheadCap, playheadCap, playheadLine } from './playhead'
import type { Orientation, ViewParams } from './transform'

const view = (orientation: Orientation, scrollTick = 0): ViewParams => ({
  orientation,
  time: { kind: 'musical', pxPerTick: 0.1 },
  pitch: uniformPitchAxis({ low: 60, high: 71 }, 10),
  scrollTick,
  pitchScrollPx: 0,
  viewport: { width: 400, height: 300 },
})

describe('the playhead', () => {
  it('has its cap at the left end in falling and the top in the roll', () => {
    expect(playheadCap(view('falling'), 960)).toEqual({ x: 0, y: 198, width: 12, height: 12 })
    expect(playheadCap(view('roll'), 960)).toEqual({ x: 90, y: 0, width: 12, height: 12 })
  })

  it('stays fully inside the area at the first tick', () => {
    expect(playheadCap(view('falling'), 0)).toEqual({ x: 0, y: 288, width: 12, height: 12 })
    expect(playheadLine(view('falling'), 0)?.from.y).toBe(299.25)
    expect(playheadLine(view('roll'), 0)?.from.x).toBe(0.75)
  })

  it('isn’t there when its tick is off screen', () => {
    expect(playheadLine(view('falling', 960), 480)).toBeNull()
    expect(playheadLine(view('roll'), 9600)).toBeNull()
    expect(onPlayheadCap(view('falling', 960), 480, 6, 294)).toBe(false)
  })

  it('is grabbed only on its cap', () => {
    expect(onPlayheadCap(view('falling'), 960, 6, 204)).toBe(true)
    expect(onPlayheadCap(view('falling'), 960, 20, 204)).toBe(false)
  })
})

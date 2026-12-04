import { describe, expect, it } from 'vitest'
import { wheelAction, type WheelLike } from './wheel'

const wheel = (over: Partial<WheelLike>): WheelLike => ({
  deltaX: 0,
  deltaY: 0,
  deltaMode: 0,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...over,
})

describe('wheelAction', () => {
  it('scrolls later music into view on wheel up in falling view', () => {
    expect(wheelAction(wheel({ deltaY: -100 }), 'falling', 800)).toEqual({
      kind: 'scroll',
      timePx: 100,
      pitchPx: 0,
    })
  })

  it('scrolls pitch in the piano roll, with lines counted as 16px', () => {
    expect(wheelAction(wheel({ deltaY: 3, deltaMode: 1 }), 'roll', 800)).toEqual({
      kind: 'scroll',
      timePx: 0,
      pitchPx: -48,
    })
  })

  it('scrolls time in the piano roll with Shift or a horizontal wheel', () => {
    expect(wheelAction(wheel({ deltaY: 100, shiftKey: true }), 'roll', 800)).toEqual({
      kind: 'scroll',
      timePx: 100,
      pitchPx: 0,
    })
    expect(wheelAction(wheel({ deltaX: 40 }), 'roll', 800)).toEqual({
      kind: 'scroll',
      timePx: 40,
      pitchPx: 0,
    })
  })

  it('counts pages as the page height', () => {
    expect(wheelAction(wheel({ deltaY: 1, deltaMode: 2 }), 'falling', 500)).toEqual({
      kind: 'scroll',
      timePx: -500,
      pitchPx: 0,
    })
  })

  it('zooms with Ctrl or Cmd (and trackpad pinch)', () => {
    const z = wheelAction(wheel({ deltaY: -100, ctrlKey: true }), 'falling', 800)
    expect(z.kind).toBe('zoom')
    if (z.kind === 'zoom') expect(z.factor).toBeCloseTo(Math.exp(0.15))
    expect(wheelAction(wheel({ deltaY: 50, metaKey: true }), 'roll', 800).kind).toBe('zoom')
  })

  it('never returns NaN', () => {
    const a = wheelAction(wheel({ deltaY: NaN }), 'roll', 800)
    expect(Object.values(a).some((v) => typeof v === 'number' && Number.isNaN(v))).toBe(false)
  })
})

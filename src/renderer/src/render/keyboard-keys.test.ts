import { describe, expect, it } from 'vitest'
import { LAYOUT_RANGES } from '@shared/constants'
import { keyAt, planKeyboard } from './keyboard-keys'
import { layoutCanvas, viewParams } from './viewport'

const R88 = LAYOUT_RANGES[88]

describe('planKeyboard', () => {
  it('lays out all 88 keys along the bottom in falling view', () => {
    const layout = layoutCanvas('falling', { width: 1040, height: 800 }, R88)
    const view = viewParams(
      { orientation: 'falling', pxPerTick: 0.1, scrollTick: 0, pitchScrollPx: 0 },
      layout,
    )
    const keys = planKeyboard(view, layout)
    expect(keys.filter((k) => !k.black)).toHaveLength(52)
    expect(keys.filter((k) => k.black)).toHaveLength(36)
    expect(keys[0]).toEqual({
      pitch: 21,
      black: false,
      rect: { x: 0, y: 700, width: 20, height: 100 },
    })
    const lane = layout.pitch.span(22)
    expect(keys.find((k) => k.pitch === 22)?.rect).toEqual({
      x: lane.start,
      y: 700,
      width: lane.end - lane.start,
      height: 62,
    })
    // White keys tile the keyboard without gaps.
    const whites = keys.filter((k) => !k.black).map((k) => k.rect)
    whites.forEach((rect, i) => {
      expect(rect.width).toBeCloseTo(20)
      expect(rect.x).toBeCloseTo(i * 20)
    })
    // Whites first, then blacks, so blacks draw on top.
    const firstBlack = keys.findIndex((k) => k.black)
    expect(keys.slice(firstBlack).every((k) => k.black)).toBe(true)
  })

  it('stacks visible rows on the left in the piano roll', () => {
    const layout = layoutCanvas('roll', { width: 1000, height: 600 }, R88)
    const view = viewParams(
      { orientation: 'roll', pxPerTick: 0.1, scrollTick: 0, pitchScrollPx: 253 },
      layout,
    )
    const keys = planKeyboard(view, layout)
    // Its own row, and up to the seam halfway across C♯4's.
    expect(keys.find((k) => k.pitch === 60)?.rect).toEqual({ x: 0, y: 286, width: 72, height: 21 })
    for (const k of keys) {
      expect(k.rect.y + k.rect.height).toBeGreaterThan(0)
      expect(k.rect.y).toBeLessThan(600)
    }
    expect(keys.length).toBeLessThan(88)
    const black = keys.find((k) => k.black)
    expect(black?.rect.width).toBeCloseTo(43.2)
    expect((black?.rect.x ?? 0) + (black?.rect.width ?? 0)).toBeCloseTo(72)
  })
})

describe('keyAt', () => {
  const plan = (orientation: 'falling' | 'roll') => {
    const layout = layoutCanvas(orientation, { width: 1040, height: 800 }, R88)
    const view = viewParams(
      { orientation, pxPerTick: 0.1, scrollTick: 0, pitchScrollPx: 0 },
      layout,
    )
    return planKeyboard(view, layout)
  }

  it.each(['falling', 'roll'] as const)('maps the centre of each key back to it (%s)', (o) => {
    const keys = plan(o)
    for (const k of keys) {
      // A white key's centre can sit under a black key; test the uncovered part instead.
      const covered = (x: number, y: number) =>
        !k.black &&
        keys.some(
          (b) =>
            b.black &&
            x >= b.rect.x &&
            x < b.rect.x + b.rect.width &&
            y >= b.rect.y &&
            y < b.rect.y + b.rect.height,
        )
      let x = k.rect.x + k.rect.width / 2
      let y = k.rect.y + k.rect.height / 2
      if (covered(x, y)) {
        // Falling: the bottom of a white key is clear. Roll: the far left is clear.
        if (o === 'falling') y = k.rect.y + k.rect.height - 2
        else x = k.rect.x + 2
      }
      expect(keyAt(keys, x, y)).toBe(k.pitch)
    }
  })

  it('a point on a black key that overlaps a white key gives the black key', () => {
    const keys = plan('falling')
    const black = keys.find((k) => k.pitch === 61)
    if (!black) throw new Error('no C#4')
    const x = black.rect.x + 1
    const y = black.rect.y + 1
    expect(keys.some((k) => !k.black && x >= k.rect.x && x < k.rect.x + k.rect.width)).toBe(true)
    expect(keyAt(keys, x, y)).toBe(61)
  })

  it('finds a key everywhere on the keyboard in the roll, white ones beside a black key too', () => {
    const keys = plan('roll')
    const black = keys.find((k) => k.pitch === 61)?.rect
    if (!black) throw new Error('no C#4')
    expect(keyAt(keys, 2, black.y + black.height - 1)).toBe(60)
    expect(keyAt(keys, 2, black.y + 1)).toBe(62)
    for (let y = 0; y < 800; y++) expect(keyAt(keys, 2, y)).not.toBeNull()
  })

  it('outside the keyboard is null', () => {
    expect(keyAt(plan('falling'), 500, 10)).toBeNull()
  })
})

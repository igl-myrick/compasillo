import { describe, expect, it } from 'vitest'
import {
  BACKGROUNDS,
  COLOR_TOKENS,
  buildTheme,
  cssVarName,
  deriveBlackKeyShade,
  deriveInk,
  noteRadius,
  resolveBackground,
} from './tokens'

const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]

const hue = (hex: string): number => {
  const [r, g, b] = rgb(hex).map((v) => v / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (d === 0) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

const near = (actual: string, expected: string, tolerance: number): void => {
  const a = rgb(actual)
  const e = rgb(expected)
  a.forEach((v, i) => {
    expect(Math.abs(v - (e[i] ?? 0))).toBeLessThanOrEqual(tolerance)
  })
}

describe('COLOR_TOKENS', () => {
  it('matches the UI spec §3.1 table', () => {
    expect(COLOR_TOKENS).toEqual({
      'bg.gradientTop': '#0b1020',
      'bg.gradientBottom': '#16204a',
      'surface.1': '#121933',
      'surface.2': '#1a2346',
      'surface.inset': '#0b1020',
      'border.1': '#263055',
      'border.2': '#2c3766',
      'text.primary': '#dfe5ff',
      'text.muted': '#8a93b8',
      'text.faint': '#5d668c',
      accent: '#45d3c4',
      'accent.ink': '#06201d',
      'accent.focus': 'rgba(69,211,196,.25)',
      danger: '#ff5d6c',
      'danger.gap': '#0a0f1e',
      'hand.right': '#45d3c4',
      'hand.left': '#f4a259',
      'hand.unassigned': '#7a849f',
      'grid.downbeat': 'rgba(200,210,255,.22)',
      'grid.downbeatChanged': 'rgba(200,210,255,.32)',
      'grid.beat': 'rgba(160,180,255,.07)',
      'grid.blackKeyLane': 'rgba(0,0,0,.18)',
      'label.change': 'rgba(223,229,255,.55)',
      'select.outline': '#ffffff',
      'select.box': 'rgba(255,255,255,.06)',
      'note.hover': 'rgba(255,255,255,.14)',
      scrim: 'rgba(5,8,18,.7)',
      playhead: '#ffffff',
      'playhead.quiet': 'rgba(255,255,255,.32)',
      insertion: '#dfe5ff',
      'key.white': '#e8ebf3',
      'key.whiteHeld': '#bcc2d2',
      'key.blackHeld': '#3d4560',
      'key.black': '#0f1426',
      'key.frame': '#2a3360',
    })
  })
})

describe('resolveBackground', () => {
  it('returns the §3.2 presets', () => {
    expect(resolveBackground('deepSea')).toEqual({
      kind: 'linear',
      top: '#061417',
      bottom: '#0c2f33',
    })
    expect(resolveBackground('solid')).toEqual({ kind: 'solid', color: '#10162e' })
  })

  it('falls back to Midnight for an unknown id', () => {
    expect(resolveBackground('aurora')).toEqual(BACKGROUNDS.midnight)
  })
})

describe('noteRadius', () => {
  it('is 12% of the key width, clamped to 2–6px', () => {
    expect(noteRadius(10)).toBe(2)
    expect(noteRadius(20)).toBe(2)
    expect(noteRadius(30)).toBe(4)
    expect(noteRadius(60)).toBe(6)
  })
})

describe('deriveInk', () => {
  it('lands near the spec sample inks', () => {
    near(deriveInk('#45d3c4'), '#0a3a35', 6)
    near(deriveInk('#f4a259'), '#4a2606', 6)
  })

  const hueDiff = (a: string, b: string): number => {
    const diff = Math.abs(hue(a) - hue(b))
    return Math.min(diff, 360 - diff)
  }

  it('keeps the hue of saturated colors within 1°', () => {
    for (const c of ['#45d3c4', '#f4a259', '#3366ff', '#ff5d6c', '#11aa22']) {
      expect(hueDiff(deriveInk(c), c)).toBeLessThanOrEqual(1)
    }
  })

  it('keeps the hue of a grey within what 8-bit rounding allows', () => {
    // A dark, low-chroma ink spans only a few RGB steps, so each step moves the hue
    // by up to 60° / chroma steps.
    const ink = deriveInk('#7a849f')
    const [r, g, b] = rgb(ink)
    const chromaSteps = Math.max(r, g, b) - Math.min(r, g, b)
    expect(hueDiff(ink, '#7a849f')).toBeLessThanOrEqual(60 / chromaSteps)
  })
})

describe('cssVarName', () => {
  it('turns dots and camelCase into kebab-case', () => {
    expect(cssVarName('bg.gradientTop')).toBe('--bg-gradient-top')
    expect(cssVarName('surface.1')).toBe('--surface-1')
    expect(cssVarName('hand.right.ink')).toBe('--hand-right-ink')
  })
})

describe('buildTheme', () => {
  it('applies a hand override and derives its ink', () => {
    const theme = buildTheme({ left: '#3366ff' })
    expect(theme.colors['hand.left']).toBe('#3366ff')
    expect(theme.colors['hand.left.ink']).toBe(deriveInk('#3366ff'))
    expect(theme.colors['hand.right']).toBe(COLOR_TOKENS['hand.right'])
  })

  it('derives default inks', () => {
    expect(buildTheme().colors['hand.right.ink']).toBe(deriveInk('#45d3c4'))
  })
})

const hsl = (hex: string): { h: number; s: number; l: number } => {
  const [r, g, b] = rgb(hex).map((v) => v / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  return { h: hue(hex), s: d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l }
}

describe('deriveBlackKeyShade', () => {
  it('lowers lightness by 0.14 and keeps hue and saturation', () => {
    const base = hsl('#45d3c4')
    const shade = hsl(deriveBlackKeyShade('#45d3c4'))
    expect(Math.abs(shade.h - base.h)).toBeLessThanOrEqual(1)
    expect(Math.abs(shade.s - base.s)).toBeLessThanOrEqual(0.01)
    expect(Math.abs(shade.l - (base.l - 0.14))).toBeLessThanOrEqual(0.005)
  })

  it('keeps black black', () => {
    expect(deriveBlackKeyShade('#000000')).toBe('#000000')
  })

  it('darkens white to a light grey', () => {
    expect(deriveBlackKeyShade('#ffffff')).toBe('#dbdbdb')
  })

  it('gives a valid color for a grey', () => {
    expect(deriveBlackKeyShade('#7a849f')).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('deriveInk output', () => {
  it('is unchanged for the default hand colors', () => {
    expect(deriveInk('#45d3c4')).toBe('#0f3e39')
    expect(deriveInk('#f4a259')).toBe('#482405')
    expect(deriveInk('#7a849f')).toBe('#20232c')
  })
})

describe('buildTheme black-key shade', () => {
  it('derives a shade for a custom hand color', () => {
    expect(buildTheme({ right: '#ff0000' }).colors['hand.right.black']).toBe(
      deriveBlackKeyShade('#ff0000'),
    )
  })
})

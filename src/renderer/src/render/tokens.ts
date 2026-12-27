// The single source of truth for the theme (UI_SPEC §3). The React chrome reads these
// as CSS custom properties written by applyTheme; the canvas reads this module
// directly, so it never calls getComputedStyle.
import { BACKGROUND_PRESETS } from '@shared/constants'

const TEXT_PRIMARY = '#dfe5ff'

export const COLOR_TOKENS = {
  'bg.gradientTop': '#0b1020',
  'bg.gradientBottom': '#16204a',
  'surface.1': '#121933',
  'surface.2': '#1a2346',
  'surface.inset': '#0b1020',
  'border.1': '#263055',
  'border.2': '#2c3766',
  'text.primary': TEXT_PRIMARY,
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
  insertion: TEXT_PRIMARY,
  'key.white': '#e8ebf3',
  'key.black': '#0f1426',
  'key.whiteHeld': '#bcc2d2',
  'key.blackHeld': '#3d4560',
  'key.frame': '#2a3360',
} as const

export type ColorToken = keyof typeof COLOR_TOKENS

export const TYPE_SCALE = {
  label: 11,
  body: 12.5,
  popoverTitle: 13,
  dialogTitle: 15,
  heading: 18,
  startAction: 24,
} as const
export const SPACE = [4, 6, 8, 10, 12, 14, 16, 24] as const
export const RADIUS = { chip: 4, control: 6, panel: 8, popover: 10 } as const
export const SHADOW = {
  popover: '0 14px 36px rgba(0,0,0,.6)',
  drawer: '-18px 0 40px rgba(0,0,0,.45)',
} as const
export const MOTION_MS = { hover: 120, drawer: 180 } as const
export const FONT_FAMILY = 'Manrope, system-ui, sans-serif'

export type BackgroundId = (typeof BACKGROUND_PRESETS)[number]
export type Background =
  { kind: 'linear'; top: string; bottom: string } | { kind: 'solid'; color: string }

export const BACKGROUNDS: Record<BackgroundId, Background> = {
  midnight: { kind: 'linear', top: '#0b1020', bottom: '#16204a' },
  solid: { kind: 'solid', color: '#10162e' },
  dusk: { kind: 'linear', top: '#120c22', bottom: '#2a1846' },
  deepSea: { kind: 'linear', top: '#061417', bottom: '#0c2f33' },
  ember: { kind: 'linear', top: '#140d0b', bottom: '#2d1a14' },
}

const isBackgroundId = (id: string): id is BackgroundId =>
  (BACKGROUND_PRESETS as readonly string[]).includes(id)

export const resolveBackground = (id: string): Background =>
  isBackgroundId(id) ? BACKGROUNDS[id] : BACKGROUNDS.midnight

export const noteRadius = (keyPx: number): number =>
  Math.min(6, Math.max(2, Math.round(0.12 * keyPx)))

const toHex = (v: number): string =>
  Math.round(Math.min(1, Math.max(0, v)) * 255)
    .toString(16)
    .padStart(2, '0')

interface Hsl {
  h: number
  s: number
  l: number
}

const hexToHsl = (hex: string): Hsl => {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  return { h: (h * 60 + 360) % 360, s, l }
}

const hslToHex = ({ h, s, l }: Hsl): string => {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x]
  return `#${toHex(r1 + m)}${toHex(g1 + m)}${toHex(b1 + m)}`
}

/**
 * The hand color at HSL lightness 0.15, same hue and saturation. The spec's sample
 * inks sit at about 22% HSV value, which is this lightness for those colors; deriving
 * it means a custom hand color always gets a matching ink.
 */
export const deriveInk = (hex: string): string => hslToHex({ ...hexToHsl(hex), l: 0.15 })

/**
 * The fill of notes on black keys (UI_SPEC §3.1): the hand color 0.14 darker in HSL
 * lightness, same hue and saturation. Derived, like the ink, so custom colors get a
 * matching shade. The amount is provisional, to be tuned by eye.
 */
export const deriveBlackKeyShade = (hex: string): string => {
  const hsl = hexToHsl(hex)
  return hslToHex({ ...hsl, l: Math.max(0, hsl.l - 0.14) })
}

export type HandColorKey = 'left' | 'right' | 'unassigned'
type InkToken = `hand.${HandColorKey}.ink`
type BlackKeyToken = `hand.${HandColorKey}.black`

export interface Theme {
  colors: Record<ColorToken | InkToken | BlackKeyToken, string>
}

const HAND_KEYS: readonly HandColorKey[] = ['left', 'right', 'unassigned']

export const buildTheme = (handColors: Partial<Record<HandColorKey, string>> = {}): Theme => {
  const colors: Record<string, string> = { ...COLOR_TOKENS }
  for (const hand of HAND_KEYS) {
    const color = handColors[hand] ?? COLOR_TOKENS[`hand.${hand}`]
    colors[`hand.${hand}`] = color
    colors[`hand.${hand}.ink`] = deriveInk(color)
    colors[`hand.${hand}.black`] = deriveBlackKeyShade(color)
  }
  return { colors: colors }
}

export const cssVarName = (token: string): string =>
  `--${token
    .replace(/\./g, '-')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()}`

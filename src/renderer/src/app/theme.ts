import {
  FONT_FAMILY,
  MOTION_MS,
  RADIUS,
  SHADOW,
  SPACE,
  TYPE_SCALE,
  cssVarName,
  type Theme,
} from '../render/tokens'

export type StyleTarget = { setProperty(name: string, value: string): void }

/** Writes every theme token as a CSS custom property for the React chrome. */
export const applyTheme = (target: StyleTarget, theme: Theme): void => {
  for (const [token, value] of Object.entries(theme.colors)) {
    target.setProperty(cssVarName(token), value)
  }
  for (const [name, px] of Object.entries(TYPE_SCALE)) {
    target.setProperty(cssVarName(`type.${name}`), `${px}px`)
  }
  SPACE.forEach((px, i) => {
    target.setProperty(`--space-${i}`, `${px}px`)
  })
  for (const [name, px] of Object.entries(RADIUS)) {
    target.setProperty(cssVarName(`radius.${name}`), `${px}px`)
  }
  for (const [name, value] of Object.entries(SHADOW)) {
    target.setProperty(cssVarName(`shadow.${name}`), value)
  }
  for (const [name, ms] of Object.entries(MOTION_MS)) {
    target.setProperty(cssVarName(`motion.${name}`), `${ms}ms`)
  }
  target.setProperty('--font-family', FONT_FAMILY)
}

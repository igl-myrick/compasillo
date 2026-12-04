import { describe, expect, it } from 'vitest'
import { COLOR_TOKENS, FONT_FAMILY, buildTheme, cssVarName } from '../render/tokens'
import { applyTheme } from './theme'

const record = (): { props: Map<string, string>; setProperty(n: string, v: string): void } => {
  const props = new Map<string, string>()
  return { props, setProperty: (n, v) => void props.set(n, v) }
}

describe('applyTheme', () => {
  it('writes colors and the size, radius, shadow, motion and font tokens', () => {
    const target = record()
    applyTheme(target, buildTheme())
    expect(target.props.get('--accent')).toBe('#45d3c4')
    expect(target.props.get('--hand-left-ink')).toMatch(/^#[0-9a-f]{6}$/)
    expect(target.props.get('--radius-popover')).toBe('10px')
    expect(target.props.get('--font-family')).toBe(FONT_FAMILY)
    expect(target.props.get('--shadow-drawer')).toBe('-18px 0 40px rgba(0,0,0,.45)')
    expect(target.props.get('--motion-drawer')).toBe('180ms')
    expect(target.props.get('--type-start-action')).toBe('24px')
    expect(target.props.get('--space-3')).toBe('10px')
    for (const token of Object.keys(COLOR_TOKENS)) {
      expect(target.props.has(cssVarName(token))).toBe(true)
    }
  })
})

import { describe, expect, it } from 'vitest'
import { DOT_PATH, GLYPH_ADVANCE, GLYPH_PATHS, type GlyphName } from './glyphs'

const NAMES: GlyphName[] = ['whole', 'half', 'quarter', 'eighth', 'sixteenth', 'sharp', 'flat']

describe('glyphs', () => {
  it('has a path for every glyph', () => {
    for (const name of NAMES) {
      expect(GLYPH_PATHS[name].length).toBeGreaterThan(0)
      expect(GLYPH_PATHS[name].startsWith('M')).toBe(true)
    }
    expect(DOT_PATH.startsWith('M')).toBe(true)
  })

  it('has advances inside the 24-unit box', () => {
    for (const name of NAMES) {
      expect(GLYPH_ADVANCE[name]).toBeGreaterThanOrEqual(1)
      expect(GLYPH_ADVANCE[name]).toBeLessThanOrEqual(24)
    }
  })
})

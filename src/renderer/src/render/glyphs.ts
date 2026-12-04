// Music symbols as vector paths (UI_SPEC §3.3). Manrope has no music glyphs and
// system fallbacks differ per OS, so the chrome (inline SVG) and the canvas (Path2D)
// share these. Each path sits in a 0–24 unit box with the note head's baseline near
// y 18. Holes are drawn with the opposite winding, so the default nonzero fill works
// in both SVG and Path2D.

export type GlyphName = 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth' | 'sharp' | 'flat'

// A filled head tilted 20°, centered at (8, 18).
const HEAD = 'M3.3 19.71a5 3.6 -20 1 0 9.4 -3.42a5 3.6 -20 1 0 -9.4 3.42Z'
// The hole of an open head, drawn the other way round.
const HEAD_HOLE = 'M5.38 19.84a3.2 1.6 -35 1 1 5.24 -3.68a3.2 1.6 -35 1 1 -5.24 3.68Z'
const STEM = 'M11.5 16.6V3h1.2v13.6Z'
const FLAG =
  'M12.7 3h.1c.4 2.6 4.9 4.4 4.9 8.8c0 1.4 -.4 2.6 -1.1 3.6c.4 -.9 .6 -1.9 .6 -2.8c0 -3.1 -2.9 -4.8 -4.5 -5.4Z'
const LOWER_FLAG =
  'M12.7 7.5h.1c.4 2.6 4.9 4.4 4.9 8.8c0 1.4 -.4 2.6 -1.1 3.6c.4 -.9 .6 -1.9 .6 -2.8c0 -3.1 -2.9 -4.8 -4.5 -5.4Z'

export const GLYPH_PATHS: Record<GlyphName, string> = {
  whole:
    'M2 18a6 3.8 0 1 0 12 0a6 3.8 0 1 0 -12 0Z' +
    'M6.2 15.86a2.8 2.2 50 1 1 3.6 4.28a2.8 2.2 50 1 1 -3.6 -4.28Z',
  half: HEAD + HEAD_HOLE + STEM,
  quarter: HEAD + STEM,
  eighth: HEAD + STEM + FLAG,
  sixteenth: HEAD + STEM + FLAG + LOWER_FLAG,
  sharp:
    'M4.5 22V4h1.2v18Z' +
    'M8.3 20V2h1.2v18Z' +
    'M2 10.2L12 7.2v2.4L2 12.6Z' +
    'M2 16.2L12 13.2v2.4L2 18.6Z',
  flat:
    'M3 21V1h1.2v20Z' +
    'M4.2 21c3 -1.6 6.5 -3.8 6.5 -7c0 -2.2 -1.6 -3.4 -3.3 -3.4c-1.2 0 -2.3 .6 -3.2 1.4v1.9' +
    'c.9 -1 1.9 -1.6 2.8 -1.6c1 0 1.7 .7 1.7 1.9c0 2.2 -2.4 4.4 -4.5 5.6Z',
}

/** The augmentation dot, in its own box: draw it at the note glyph's advance. */
export const DOT_PATH = 'M1 17.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0Z'
export const DOT_ADVANCE = 5

export const GLYPH_ADVANCE: Record<GlyphName, number> = {
  whole: 16,
  half: 14,
  quarter: 14,
  eighth: 18,
  sixteenth: 18,
  sharp: 13,
  flat: 11,
}

// Text with ♯, ♭ and note values drawn as vector glyphs (UI_SPEC §3.3), shared by the
// change labels and Showcase's note names.
import { DOT_ADVANCE, DOT_PATH, GLYPH_ADVANCE, GLYPH_PATHS } from '../glyphs'
import type { LabelPart } from '../markers'
import type { DrawContext } from '../renderer'

/** Glyph paths sit in a 24-unit box; a note head reaches down to about y 21. */
const GLYPH_BASELINE = 21

const paths = new Map<string, Path2D>()
const pathFor = (d: string): Path2D => {
  let path = paths.get(d)
  if (!path) {
    path = new Path2D(d)
    paths.set(d, path)
  }
  return path
}

const partWidth = (ctx: DrawContext, part: LabelPart, glyphScale: number): number => {
  if ('text' in part) return ctx.measureText(part.text).width
  if ('glyph' in part) return GLYPH_ADVANCE[part.glyph] * glyphScale
  const dot = part.noteValue.dotted ? DOT_ADVANCE : 0
  return (GLYPH_ADVANCE[part.noteValue.glyph] + dot) * glyphScale
}

/** In the context's current font. */
export const partsWidth = (
  ctx: DrawContext,
  parts: readonly LabelPart[],
  glyphScale: number,
): number => parts.reduce((sum, p) => sum + partWidth(ctx, p, glyphScale), 0)

const fillGlyph = (
  ctx: DrawContext,
  d: string,
  x: number,
  baseline: number,
  scale: number,
): void => {
  ctx.save()
  ctx.translate(x, baseline - GLYPH_BASELINE * scale)
  ctx.scale(scale, scale)
  ctx.fill(pathFor(d))
  ctx.restore()
}

/** From `x` rightward, in the current font and fill. The text must be left-aligned. */
export const drawParts = (
  ctx: DrawContext,
  parts: readonly LabelPart[],
  startX: number,
  baseline: number,
  glyphScale: number,
): void => {
  let x = startX
  for (const part of parts) {
    if ('text' in part) {
      ctx.fillText(part.text, x, baseline)
    } else if ('glyph' in part) {
      fillGlyph(ctx, GLYPH_PATHS[part.glyph], x, baseline, glyphScale)
    } else {
      const { glyph, dotted } = part.noteValue
      fillGlyph(ctx, GLYPH_PATHS[glyph], x, baseline, glyphScale)
      if (dotted) {
        fillGlyph(ctx, DOT_PATH, x + GLYPH_ADVANCE[glyph] * glyphScale, baseline, glyphScale)
      }
    }
    x += partWidth(ctx, part, glyphScale)
  }
}

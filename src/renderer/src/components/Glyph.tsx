import { DOT_ADVANCE, DOT_PATH, GLYPH_ADVANCE, GLYPH_PATHS, type GlyphName } from '../render/glyphs'

/**
 * A music symbol as inline SVG, `size` px tall. Decorative: the text it sits in
 * carries the accessible label (for example "Quarter note equals").
 */
export function Glyph({
  name,
  dotted = false,
  size,
}: {
  name: GlyphName
  dotted?: boolean
  size: number
}): React.JSX.Element {
  const advance = GLYPH_ADVANCE[name]
  const width = advance + (dotted ? DOT_ADVANCE : 0)
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={(width * size) / 24}
      height={size}
      viewBox={`0 0 ${String(width)} 24`}
      fill="currentColor"
      style={{ verticalAlign: 'middle', flex: 'none' }}
    >
      <path d={GLYPH_PATHS[name]} />
      {dotted && <path d={DOT_PATH} transform={`translate(${String(advance)} 0)`} />}
    </svg>
  )
}

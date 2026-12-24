import { Glyph } from '../../components/Glyph'
import { labelText, type LabelPart } from '../../render/markers'
import styles from './LabelText.module.css'

/** A change label as the canvas draws it, music symbols as vector glyphs. */
export function LabelText({
  parts,
  size = 14,
}: {
  parts: readonly LabelPart[]
  size?: number
}): React.JSX.Element {
  return (
    <span className={styles.label}>
      {/* The glyphs are decorative; this carries the text for screen readers. */}
      <span className={styles.hidden}>{labelText(parts)}</span>
      <span aria-hidden="true" className={styles.visual}>
        {parts.map((p, i) =>
          'text' in p ? (
            <span key={i}>{p.text}</span>
          ) : 'glyph' in p ? (
            <Glyph key={i} name={p.glyph} size={size} />
          ) : (
            <Glyph key={i} name={p.noteValue.glyph} dotted={p.noteValue.dotted} size={size} />
          ),
        )}
      </span>
    </span>
  )
}

import { Segmented } from '../../components/Segmented'
import type { Layout } from '../../model/types'
import { useAudioStore } from '../../state/audio'
import { EXTENDED_WARNING, showsExtendedWarning } from './extended-warning'
import styles from './LayoutControl.module.css'

const OPTIONS: ReadonlyArray<{ layout: Layout; range: string }> = [
  { layout: 61, range: 'C2–C7' },
  { layout: 88, range: 'A0–C8' },
  { layout: 128, range: 'Extended' },
]

type Props = {
  value: Layout
  onChange: (layout: Layout) => void
  isDisabled?: (layout: Layout) => boolean
}

/** The keyboard choice, with the Extended warning, for the New dialog and the Project drawer. */
export function LayoutControl({ value, onChange, isDisabled }: Props): React.JSX.Element {
  const keyRange = useAudioStore((s) => s.keyRange)
  return (
    <>
      <Segmented<`${Layout}`>
        ariaLabel="Keyboard"
        value={String(value) as `${Layout}`}
        onChange={(v) => {
          onChange(Number(v) as Layout)
        }}
        options={OPTIONS.map(({ layout, range }) => ({
          value: String(layout) as `${Layout}`,
          label: (
            <>
              <b>{layout}</b>
              <span className={styles.range}>{range}</span>
            </>
          ),
          ariaLabel: `${String(layout)} ${range}`,
          disabled: isDisabled?.(layout),
        }))}
      />
      {showsExtendedWarning(value, keyRange) && (
        <p className={styles.warning} role="status">
          {EXTENDED_WARNING}
        </p>
      )}
    </>
  )
}

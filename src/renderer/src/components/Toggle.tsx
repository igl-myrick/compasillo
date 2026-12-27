import { useId } from 'react'
import styles from './Toggle.module.css'

/** An on/off switch: a native checkbox, so the keyboard and screen readers know it. */
export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (on: boolean) => void
}): React.JSX.Element {
  const id = useId()
  return (
    <div className={styles.toggleRow}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className={styles.switch}
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked)
        }}
      />
    </div>
  )
}

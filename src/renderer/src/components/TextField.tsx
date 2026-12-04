import { useEffect, useId, useRef, type InputHTMLAttributes } from 'react'
import styles from './TextField.module.css'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: string
  /** Focus and select the whole value on mount. */
  autoSelect?: boolean | undefined
  className?: string | undefined
}

export function TextField({ label, autoSelect, className, ...rest }: Props): React.JSX.Element {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!autoSelect) return
    ref.current?.focus()
    ref.current?.select()
  }, [autoSelect])
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input ref={ref} id={id} className={styles.input} spellCheck={false} {...rest} />
    </div>
  )
}

import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import styles from './Segmented.module.css'

export type SegmentedOption<T extends string> = {
  value: T
  label: ReactNode
  disabled?: boolean | undefined
  /** The accessible name when the label isn't plain text. */
  ariaLabel?: string | undefined
  tooltip?: string | undefined
}

type Props<T extends string> = {
  options: ReadonlyArray<SegmentedOption<T>>
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  tooltip?: string | undefined
  className?: string | undefined
  /** Called when the selected segment is clicked again (More… opens its editor). */
  onReselect?: ((value: T) => void) | undefined
  /**
   * After a mouse click, drop focus, so window-level editor keys (arrows) work again.
   * Keyboard choices keep focus on the group.
   */
  releaseFocusOnPointerChoice?: boolean
}

/** A radio group drawn as joined buttons. Arrow keys move and select; Tab leaves. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  tooltip,
  className,
  onReselect,
  releaseFocusOnPointerChoice = false,
}: Props<T>): React.JSX.Element {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const enabled = options.filter((o) => !o.disabled)

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0 || enabled.length === 0) return
    e.preventDefault()
    const current = enabled.findIndex((o) => o.value === value)
    const next = enabled[(current + step + enabled.length) % enabled.length]
    if (!next) return
    onChange(next.value)
    refs.current[options.indexOf(next)]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      title={tooltip}
      className={[styles.group, className].filter(Boolean).join(' ')}
      onKeyDown={onKeyDown}
    >
      {options.map((o, i) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o.ariaLabel}
            title={o.tooltip}
            disabled={o.disabled}
            tabIndex={selected ? 0 : -1}
            className={selected ? `${styles.segment} ${styles.on}` : styles.segment}
            onClick={(e) => {
              if (selected) onReselect?.(o.value)
              else onChange(o.value)
              // A click made with a key has no click count.
              if (releaseFocusOnPointerChoice && e.detail > 0) e.currentTarget.blur()
            }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import styles from './Select.module.css'

export type SelectOption<T> = {
  value: T
  label: ReactNode
  /** The accessible name, and the text typed letters jump by. */
  text: string
}

type Props<T> = {
  value: T
  options: ReadonlyArray<SelectOption<T>>
  onChange: (value: T) => void
  ariaLabel: string
  /** Where the list opens; 'above' suits a control at the bottom of the window. */
  placement?: 'below' | 'above'
  /**
   * After a mouse choice, drop focus instead of returning it to the button, so
   * window-level editor keys (arrows) work again. Keyboard choices keep focus on it.
   */
  releaseFocusOnPointerChoice?: boolean
}

/** A button that opens a listbox below it. Arrows, Enter, Esc and type-to-jump work. */
export function Select<T>({
  value,
  options,
  onChange,
  ariaLabel,
  placement = 'below',
  releaseFocusOnPointerChoice = false,
}: Props<T>): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  )
  const [active, setActive] = useState(selectedIndex)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const listId = useId()

  const close = (focusButton: boolean): void => {
    setOpen(false)
    if (focusButton) buttonRef.current?.focus()
  }

  const choose = (index: number, viaPointer = false): void => {
    const option = options[index]
    if (option) onChange(option.value)
    if (viaPointer && releaseFocusOnPointerChoice) {
      // Editor keys work with focus on the page itself, and the button would
      // turn an arrow into "open the list".
      close(false)
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    } else close(true)
  }

  useEffect(() => {
    if (!open) return
    listRef.current?.focus()
    const onPointerDown = (e: PointerEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const openList = (): void => {
    setActive(selectedIndex)
    setOpen(true)
  }

  const onButtonKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      openList()
    }
  }

  const onListKeyDown = (e: KeyboardEvent<HTMLUListElement>): void => {
    const last = options.length - 1
    if (e.key === 'ArrowDown') setActive((i) => Math.min(last, i + 1))
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1))
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(last)
    else if (e.key === 'Enter' || e.key === ' ') choose(active)
    else if (e.key === 'Escape') close(true)
    else if (e.key === 'Tab') {
      setOpen(false)
      return
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      const letter = e.key.toLowerCase()
      const from = active + 1
      const order = [...options.keys()].map((k) => (from + k) % options.length)
      const hit = order.find((i) => options[i]?.text.toLowerCase().startsWith(letter))
      if (hit !== undefined) setActive(hit)
    } else return
    // Handled here: Esc must not also close the dialog around us, nor Enter submit it.
    e.preventDefault()
    e.stopPropagation()
  }

  const current = options[selectedIndex]

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => {
          if (open) close(false)
          else openList()
        }}
        onKeyDown={onButtonKeyDown}
      >
        <span className={styles.value}>{current?.label}</span>
        <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10">
          <path d="M2 3.5l3 3 3-3" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          aria-activedescendant={`${listId}-${String(active)}`}
          tabIndex={-1}
          className={[styles.list, placement === 'above' ? styles.above : undefined]
            .filter(Boolean)
            .join(' ')}
          onKeyDown={onListKeyDown}
        >
          {options.map((o, i) => (
            <li
              key={o.text}
              id={`${listId}-${String(i)}`}
              role="option"
              aria-selected={i === selectedIndex}
              aria-label={o.text}
              className={[
                styles.option,
                i === active ? styles.active : undefined,
                i === selectedIndex ? styles.selected : undefined,
              ]
                .filter(Boolean)
                .join(' ')}
              onPointerEnter={() => {
                setActive(i)
              }}
              onClick={() => {
                choose(i, true)
              }}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

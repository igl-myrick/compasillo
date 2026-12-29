import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { Rect } from '../render/transform'
import styles from './Popover.module.css'

/** Space between the anchor and the panel, and between the panel and the stage's edge. */
const GAP = 4

type Props = {
  /** In the positioned parent's CSS px. */
  anchor: Rect
  /** The accessible name, usually the popover's title. */
  label: string
  onClose: () => void
  /** A title bar with a close button, as the marker editors have. */
  title?: string
  children: ReactNode
  /** The button that toggles this popover: a press on it is left to its own click. */
  trigger?: HTMLElement | null
  /** Focus the panel on open, so its keys reach it before the editor's. */
  autoFocus?: boolean
  /** With autoFocus, the element inside to focus instead of the panel. */
  focusRef?: RefObject<HTMLElement | null>
  className?: string
  onPointerEnter?: () => void
  onPointerLeave?: () => void
}

/**
 * A floating panel beside a rect inside the stage (UI_SPEC §7), kept inside it: below
 * the anchor, or above when there's no room. Esc and a press outside call onClose;
 * Enter is left to the content.
 */
export function Popover({
  anchor,
  label,
  onClose,
  title,
  children,
  trigger = null,
  autoFocus = false,
  focusRef,
  className,
  onPointerEnter,
  onPointerLeave,
}: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  const onCloseRef = useRef(onClose)
  const triggerRef = useRef(trigger)
  useLayoutEffect(() => {
    onCloseRef.current = onClose
    triggerRef.current = trigger
  })

  // Placed once its size is known, before paint, so it never shows in the wrong spot.
  useLayoutEffect(() => {
    const el = ref.current
    const parent = el?.offsetParent
    if (!el || !(parent instanceof HTMLElement)) return
    const width = el.offsetWidth
    const height = el.offsetHeight
    const room = { width: parent.clientWidth, height: parent.clientHeight }
    const below = anchor.y + anchor.height + GAP
    const top = below + height <= room.height - GAP ? below : anchor.y - GAP - height
    setPlace({
      left: Math.max(GAP, Math.min(anchor.x, room.width - width - GAP)),
      top: Math.max(GAP, Math.min(top, room.height - height - GAP)),
    })
  }, [anchor.x, anchor.y, anchor.width, anchor.height])

  // Not before it is placed: until then it's hidden, and a hidden element can't take focus.
  const placed = place !== null
  useLayoutEffect(() => {
    if (autoFocus && placed) (focusRef?.current ?? ref.current)?.focus()
  }, [autoFocus, focusRef, placed])

  useLayoutEffect(() => {
    // Capture phase: these run before the editor's own key handling and before the
    // canvas sees the press, so a click on another tab closes this one first.
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onCloseRef.current()
    }
    const onPointerDown = (e: PointerEvent): void => {
      if (e.target instanceof Node) {
        if (ref.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return
      }
      onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown, { capture: true })
    document.addEventListener('pointerdown', onPointerDown, { capture: true })
    return () => {
      document.removeEventListener('keydown', onKeyDown, { capture: true })
      document.removeEventListener('pointerdown', onPointerDown, { capture: true })
    }
  }, [])

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className={`${styles.popover} ${className ?? ''}`}
      style={place ?? { left: anchor.x, top: anchor.y, visibility: 'hidden' }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {title !== undefined && (
        <header className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <button
            type="button"
            className={styles.close}
            aria-label="Close"
            title="Close"
            onClick={() => {
              onCloseRef.current()
            }}
          >
            <svg aria-hidden="true" width="10" height="10" viewBox="0 0 12 12">
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>
        </header>
      )}
      {children}
    </div>
  )
}

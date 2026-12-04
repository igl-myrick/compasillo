import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import styles from './Dialog.module.css'

type Props = {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode | undefined
  width?: number | undefined
  className?: string | undefined
}

/**
 * A native modal <dialog>: it traps focus and sits in the top layer, so dialogs
 * stack (the meter editor opens over the new-arrangement dialog). Esc calls onClose,
 * and focus returns to whatever opened it.
 */
export function Dialog({
  title,
  onClose,
  children,
  footer,
  width,
  className,
}: Props): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => {
    onCloseRef.current = onClose
  })

  // A layout effect, so the dialog is open before any child's effect moves focus into
  // it; showModal would otherwise take focus back.
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.showModal()
    const onCancel = (e: Event): void => {
      // The parent decides when to unmount; the browser must not close it alone.
      e.preventDefault()
      e.stopPropagation()
      onCloseRef.current()
    }
    dialog.addEventListener('cancel', onCancel)
    return () => {
      dialog.removeEventListener('cancel', onCancel)
      if (dialog.open) dialog.close()
      opener?.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={[styles.dialog, className].filter(Boolean).join(' ')}
      style={width ? { width } : undefined}
    >
      <header className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <button
          type="button"
          className={styles.close}
          aria-label="Close"
          title="Close"
          onClick={() => {
            onCloseRef.current()
          }}
        >
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
      </header>
      <div className={styles.body}>{children}</div>
      {footer && <footer className={styles.footer}>{footer}</footer>}
    </dialog>
  )
}

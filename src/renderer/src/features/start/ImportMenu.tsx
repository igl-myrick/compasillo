import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { runCommand } from '../../app/app-commands'
import { useTooltip } from '../../components/Button'
import { fileActions } from '../files/app-file-actions'
import styles from './ImportMenu.module.css'

/** Import MIDI… and, behind ▾, importing straight into Showcase (UI_SPEC §4). */
export function ImportMenu({ className }: { className: string }): React.JSX.Element {
  const tooltip = useTooltip('Import MIDI', 'file.import')
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const itemRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    itemRef.current?.focus()
    const onPointerDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && !rootRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  const close = (): void => {
    setOpen(false)
    moreRef.current?.focus()
  }

  const onMoreKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    setOpen(true)
  }

  const onMenuKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Tab') {
      setOpen(false)
      return
    }
    // One item, so the arrows have nowhere else to go.
    if (e.key === 'Escape') close()
    else if (!e.key.startsWith('Arrow') && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        type="button"
        className={`${className} ${styles.main ?? ''}`}
        title={tooltip}
        onClick={() => {
          runCommand('file.import')
        }}
      >
        Import MIDI…
      </button>
      <button
        ref={moreRef}
        type="button"
        className={`${className} ${styles.more ?? ''}`}
        aria-label="More import options"
        title="More import options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
        }}
        onKeyDown={onMoreKeyDown}
      >
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 10 10">
          <path d="M2 3.5l3 3 3-3" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          aria-label="More import options"
          className={styles.menu}
          onKeyDown={onMenuKeyDown}
        >
          <button
            ref={itemRef}
            type="button"
            role="menuitem"
            className={styles.item}
            onClick={() => {
              close()
              void fileActions.importMidi('showcase')
            }}
          >
            Import into Showcase
          </button>
        </div>
      )}
    </div>
  )
}

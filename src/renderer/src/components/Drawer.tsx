import type { ReactNode } from 'react'
import styles from './Drawer.module.css'

type Props = {
  title: string
  onClose: () => void
  children: ReactNode
}

/** A panel that slides over the canvas from the right. Esc closes it (edit.deselect). */
export function Drawer({ title, onClose, children }: Props): React.JSX.Element {
  return (
    <aside className={styles.drawer} aria-label={title}>
      <header className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </header>
      <div className={styles.body}>{children}</div>
    </aside>
  )
}

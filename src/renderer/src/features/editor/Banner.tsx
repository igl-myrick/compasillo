import { useUiStore } from '../../state/ui-store'
import styles from './Banner.module.css'

/** A slim notice across the top of the editor stage, e.g. after a file was repaired. */
export function Banner(): React.JSX.Element | null {
  const text = useUiStore((s) => s.banner)
  if (text === null) return null
  return (
    <div className={styles.banner} role="status">
      <span className={styles.text}>{text}</span>
      <button
        type="button"
        className={styles.close}
        aria-label="Dismiss"
        onClick={() => {
          useUiStore.getState().dismissBanner()
        }}
      >
        ✕
      </button>
    </div>
  )
}

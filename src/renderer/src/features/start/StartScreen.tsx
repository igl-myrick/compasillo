import { APP_NAME } from '@shared/constants'
import { runCommand } from '../../app/app-commands'
import { useTooltip } from '../../components/Button'
import { useUiStore } from '../../state/ui-store'
import styles from './StartScreen.module.css'

// UI_SPEC §5. Open and Import arrive in slices 5 and 7; they're shown disabled so the
// layout matches the mockup. The recent list, Settings and Credits come later.
export function StartScreen(): React.JSX.Element {
  const version = useUiStore((s) => s.version)
  const newTooltip = useTooltip('New arrangement', 'file.new')
  return (
    <main className={styles.screen}>
      <h1 className={styles.wordmark}>{APP_NAME}</h1>
      <div className={styles.actions}>
        <button
          type="button"
          className={`${styles.action} ${styles.primary}`}
          title={newTooltip}
          onClick={() => {
            runCommand('file.new')
          }}
        >
          <span aria-hidden="true">＋ </span>New arrangement
        </button>
        <button type="button" className={styles.action} disabled>
          Open…
        </button>
        <button type="button" className={styles.action} disabled>
          Import MIDI…
        </button>
      </div>
      {version && <footer className={styles.footer}>v{version}</footer>}
    </main>
  )
}

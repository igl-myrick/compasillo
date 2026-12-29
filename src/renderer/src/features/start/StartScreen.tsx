import { APP_NAME } from '@shared/constants'
import { runCommand } from '../../app/app-commands'
import { useTooltip } from '../../components/Button'
import { useUiStore } from '../../state/ui-store'
import { SoundfontNotice } from '../settings/SoundfontNotice'
import { ImportMenu } from './ImportMenu'
import { RecentList } from './RecentList'
import styles from './StartScreen.module.css'

// UI_SPEC §5.
export function StartScreen(): React.JSX.Element {
  const version = useUiStore((s) => s.version)
  const newTooltip = useTooltip('New arrangement', 'file.new')
  const openTooltip = useTooltip('Open', 'file.open')
  return (
    <main className={styles.screen}>
      <SoundfontNotice />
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
        <button
          type="button"
          className={styles.action}
          title={openTooltip}
          onClick={() => {
            runCommand('file.open')
          }}
        >
          Open…
        </button>
        <ImportMenu className={styles.action ?? ''} />
      </div>
      <RecentList />
      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.link}
          onClick={() => {
            runCommand('app.settings')
          }}
        >
          Settings
        </button>
        <span> · </span>
        <button
          type="button"
          className={styles.link}
          onClick={() => {
            runCommand('help.credits')
          }}
        >
          Credits
        </button>
        {version && <span> · v{version}</span>}
      </footer>
    </main>
  )
}

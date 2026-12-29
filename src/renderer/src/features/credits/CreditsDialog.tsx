import { APP_NAME } from '@shared/constants'
import { Dialog } from '../../components/Dialog'
import { useUiStore } from '../../state/ui-store'
import { APP_LICENSE_TEXT, CREDITS } from './credits'
import styles from './CreditsDialog.module.css'

// UI_SPEC §12. Everything is bundled, so it all shows offline.
export function CreditsDialog(): React.JSX.Element {
  const version = useUiStore((s) => s.version)
  return (
    <Dialog
      title="Credits & Licenses"
      onClose={() => {
        useUiStore.getState().closeDialog()
      }}
      width={620}
    >
      <div className={styles.scroll}>
        <p className={styles.app}>
          <strong>{APP_NAME}</strong>
          {version && <span className={styles.muted}>Version {version}</span>}
        </p>
        <details className={styles.item}>
          <summary className={styles.summary}>Licensed under GPL v3</summary>
          <pre className={styles.text}>{APP_LICENSE_TEXT}</pre>
        </details>
        <h3 className={styles.heading}>Third-party software and sounds</h3>
        <ul className={styles.list}>
          {CREDITS.map((credit) => (
            <li key={credit.name}>
              <details className={styles.item}>
                <summary className={styles.summary}>
                  <span>
                    {credit.name}
                    {credit.version && <span className={styles.muted}> {credit.version}</span>}
                  </span>
                  <span className={styles.muted}>
                    {credit.license} · {credit.author}
                  </span>
                </summary>
                {credit.notes && <p className={styles.notes}>{credit.notes}</p>}
                <pre className={styles.text}>{credit.text}</pre>
              </details>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  )
}

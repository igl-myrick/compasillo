import { useState } from 'react'
import { Button } from '../../components/Button'
import { fileActions } from '../files/app-file-actions'
import { useSettingsStore } from '../../state/settings-store'
import { relativeDate } from './relative-date'
import styles from './RecentList.module.css'

/** Stands in for the thumbnail until slice 6 renders one. */
function PlaceholderIcon(): React.JSX.Element {
  return (
    <svg className={styles.thumb} aria-hidden="true" viewBox="0 0 44 30">
      <path d="M12 6v12M22 10v14M32 4v10" stroke="currentColor" strokeWidth="3" />
    </svg>
  )
}

// UI_SPEC §5. Each row opens its file; the side button is Showcase (slice 6) or, for a
// file that has gone missing, Remove.
export function RecentList(): React.JSX.Element | null {
  const recent = useSettingsStore((s) => s.recent)
  // Fixed while the start screen is shown, so dates don't change under the pointer.
  const [now] = useState(() => new Date())
  if (recent.length === 0) return null
  return (
    <section className={styles.recent} aria-labelledby="recent-heading">
      <h2 id="recent-heading" className={styles.heading}>
        Recent
      </h2>
      <ul className={styles.list}>
        {recent.map((entry) => (
          <li
            key={entry.path}
            className={entry.exists ? styles.row : `${styles.row} ${styles.missing}`}
          >
            <button
              type="button"
              className={styles.open}
              title={entry.path}
              onClick={() => {
                void fileActions.openPath(entry.path)
              }}
            >
              <PlaceholderIcon />
              <span className={styles.text}>
                <span className={styles.title}>{entry.title}</span>
                <span className={styles.path}>{entry.displayPath}</span>
              </span>
              {entry.exists && (
                <span className={styles.date}>{relativeDate(now, new Date(entry.openedAt))}</span>
              )}
            </button>
            {entry.exists ? (
              <Button className={styles.side} disabled>
                Showcase ▶
              </Button>
            ) : (
              <Button
                className={styles.side}
                onClick={() => {
                  void window.api.removeRecent(entry.path).then((view) => {
                    useSettingsStore.setState({ recent: view.recent })
                  })
                }}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

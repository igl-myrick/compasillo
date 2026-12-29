import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { fileActions } from '../files/app-file-actions'
import { useSettingsStore } from '../../state/settings-store'
import { useThumbnailStore } from '../../state/thumbnail-store'
import { relativeDate } from './relative-date'
import styles from './RecentList.module.css'

/** Stands in for a file that has no picture yet. */
function PlaceholderIcon(): React.JSX.Element {
  return (
    <svg
      className={styles.thumb}
      data-testid="thumbnail-placeholder"
      aria-hidden="true"
      viewBox="0 0 44 30"
    >
      <path d="M12 6v12M22 10v14M32 4v10" stroke="currentColor" strokeWidth="3" />
    </svg>
  )
}

/** The file's picture. Decorative: the row's text names the file. */
function Thumbnail({ path }: { path: string }): React.JSX.Element {
  const version = useThumbnailStore((s) => s.version)
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let made: string | null = null
    let current = true
    window.api.readThumbnail(path).then(
      (png) => {
        if (!current) return
        // Copied, since a Blob takes only bytes it knows aren't shared.
        made = png && URL.createObjectURL(new Blob([new Uint8Array(png)], { type: 'image/png' }))
        setUrl(made)
      },
      () => undefined,
    )
    return () => {
      current = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [path, version])
  if (!url) return <PlaceholderIcon />
  return (
    <img
      className={styles.thumb}
      src={url}
      alt=""
      onError={() => {
        setUrl(null)
      }}
    />
  )
}

/** Takes the file off the list. The file itself stays. */
const remove = (path: string): void => {
  void window.api.removeRecent(path).then((view) => {
    useSettingsStore.setState({ recent: view.recent })
  })
}

// UI_SPEC §5. Each row opens its file; beside it are Showcase and a quiet ×, or
// Remove for a file that has gone missing.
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
              <Thumbnail path={entry.path} />
              <span className={styles.text}>
                <span className={styles.title}>{entry.title}</span>
                <span className={styles.path}>{entry.displayPath}</span>
              </span>
              {entry.exists && (
                <span className={styles.date}>{relativeDate(now, new Date(entry.openedAt))}</span>
              )}
            </button>
            {entry.exists ? (
              <>
                <Button
                  className={styles.side}
                  onClick={() => {
                    void fileActions.openInShowcase(entry.path)
                  }}
                >
                  Showcase ▶
                </Button>
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove “${entry.title}” from recent files`}
                  title="Remove from recent files"
                  onClick={() => {
                    remove(entry.path)
                  }}
                >
                  <svg aria-hidden="true" width="10" height="10" viewBox="0 0 12 12">
                    <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                </button>
              </>
            ) : (
              <Button
                className={styles.side}
                onClick={() => {
                  remove(entry.path)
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

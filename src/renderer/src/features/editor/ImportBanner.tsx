import { useId, useMemo, useState } from 'react'
import type { ImportReport } from '../../midi/import-midi'
import { useAudioStore } from '../../state/audio'
import { useUiStore } from '../../state/ui-store'
import { importSummary } from '../files/import-summary'
import banner from './Banner.module.css'
import styles from './ImportBanner.module.css'

function Summary({ report }: { report: ImportReport }): React.JSX.Element {
  const keyRange = useAudioStore((s) => s.keyRange)
  const { line, details } = useMemo(() => importSummary(report, keyRange), [report, keyRange])
  // Remembered by report, so another import starts with its summary closed.
  const [openFor, setOpenFor] = useState<ImportReport | null>(null)
  const open = openFor === report
  const detailsId = useId()
  return (
    <div className={styles.root}>
      <div className={styles.row}>
        <span className={banner.text} role="status">
          {line}
        </span>
        {details.length > 0 && (
          <button
            type="button"
            className={styles.details}
            aria-expanded={open}
            aria-controls={open ? detailsId : undefined}
            onClick={() => {
              setOpenFor(open ? null : report)
            }}
          >
            View summary
          </button>
        )}
        <button
          type="button"
          className={banner.close}
          aria-label="Dismiss"
          onClick={() => {
            useUiStore.getState().dismissBanner()
          }}
        >
          ✕
        </button>
      </div>
      {open && (
        // Focusable, so a long list scrolls with the keyboard too.
        <ul id={detailsId} className={styles.list} aria-label="Import summary" tabIndex={0}>
          {details.map((text, i) => (
            <li key={i}>{text}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** What a MIDI import changed (UI_SPEC §11), in the place of the other notices. */
export function ImportBanner(): React.JSX.Element | null {
  const report = useUiStore((s) => s.importReport)
  return report && <Summary report={report} />
}

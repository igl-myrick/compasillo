import { describeLength } from '../../render/durations'
import { useProjectStore } from '../../state/project-store'
import { useViewStore } from '../../state/view-store'
import { farTimeStep } from './nudge'
import styles from './NewNoteLength.module.css'

/**
 * How long a double-clicked note will be (UI_SPEC §6.3). Bars are counted against the
 * first measure, since a new note has no position yet.
 */
export function NewNoteLength(): React.JSX.Element {
  const ticks = useViewStore((s) => s.newNoteLength())
  const measureTicks = useProjectStore((s) => (s.project ? farTimeStep(s.project, []) : 0))
  return (
    <span
      className={styles.length}
      title="Resize a note to change this. Picking a grid value resets it."
      data-testid="new-note-length"
    >
      New notes: {describeLength(ticks, measureTicks)}
    </span>
  )
}

import { useProjectStore } from '../../state/project-store'
import styles from './EmptyHint.module.css'

/** Shown over the canvas until the first note exists. */
export function EmptyHint(): React.JSX.Element | null {
  const empty = useProjectStore((s) => (s.project?.tracks[0]?.notes.length ?? 0) === 0)
  if (!empty) return null
  return <div className={styles.hint}>Double-click to place your first note.</div>
}

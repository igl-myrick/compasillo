import { useEffect, useRef } from 'react'
import { splitByPitch } from '../../model/commands/hands'
import { performEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { splitOf, useUiStore } from '../../state/ui-store'
import { clampSplitPitch, splitLabel } from './split'
import styles from './SplitPopover.module.css'

const apply = (): void => {
  const split = splitOf(useUiStore.getState())
  if (!split) return
  performEdit(splitByPitch, {
    noteIds: useSelectionStore.getState().selection,
    pitch: split.pitch,
  })
  useUiStore.getState().closePanel('split')
}

const step = (delta: number): void => {
  const ui = useUiStore.getState()
  const split = splitOf(ui)
  const layout = useProjectStore.getState().project?.layout
  if (!split || !layout) return
  ui.setSplitPitch(clampSplitPitch(split.pitch + delta, layout))
}

/**
 * Split by pitch (UI_SPEC §6.6), under the selection strip. The notes show the hands they
 * would get as the pitch changes; nothing is edited until Apply.
 */
export function SplitPopover({ pitch }: { pitch: number }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  // Focus comes here, so ↑/↓, Enter and Esc reach the popover and not the editor.
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <div
      ref={ref}
      className={styles.popover}
      role="dialog"
      aria-label="Split by pitch"
      tabIndex={-1}
      onKeyDown={(e) => {
        // Enter on a button presses that button (Cancel must not apply).
        const enter = e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)
        const handled = e.key === 'ArrowUp' || e.key === 'ArrowDown' || enter || e.key === 'Escape'
        if (!handled) return
        e.preventDefault()
        e.stopPropagation()
        if (e.key === 'ArrowUp') step(1)
        else if (e.key === 'ArrowDown') step(-1)
        else if (enter) apply()
        else useUiStore.getState().closePanel('split')
      }}
    >
      <span className={styles.label} aria-live="polite">
        {splitLabel(pitch)}
      </span>
      <span className={styles.steppers}>
        <button
          type="button"
          className={styles.step}
          title="Higher"
          aria-label="Higher"
          onClick={() => {
            step(1)
          }}
        >
          ▲
        </button>
        <button
          type="button"
          className={styles.step}
          title="Lower"
          aria-label="Lower"
          onClick={() => {
            step(-1)
          }}
        >
          ▼
        </button>
      </span>
      <span className={styles.hint}>or click a key</span>
      <button
        type="button"
        className={styles.action}
        onClick={() => {
          useUiStore.getState().closePanel('split')
        }}
      >
        Cancel
      </button>
      <button type="button" className={`${styles.action} ${styles.primary}`} onClick={apply}>
        Apply
      </button>
    </div>
  )
}

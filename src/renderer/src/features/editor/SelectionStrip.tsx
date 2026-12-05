// Floats beside the selection with its velocity and length. It follows the selection and
// the view through narrow store subscriptions, never the draw loop.
import { useLayoutEffect, useRef, useState } from 'react'
import { LIMITS } from '@shared/constants'
import { changeVelocityBy, setVelocity } from '../../model/commands/notes'
import { describeSelectionLength } from '../../render/durations'
import { noteRect } from '../../render/transform'
import { viewParams } from '../../render/viewport'
import { performEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import { farTimeStep } from './nudge'
import { stripAnchor } from './strip-position'
import styles from './SelectionStrip.module.css'

const [MIN_VELOCITY, MAX_VELOCITY] = LIMITS.velocity

export function SelectionStrip(): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  const selection = useSelectionStore((s) => s.selection)
  const gestureActive = useUiStore((s) => s.gestureActive)
  const orientation = useViewStore((s) => s.orientation)
  const pxPerTick = useViewStore((s) => s.pxPerTick)
  const scrollTick = useViewStore((s) => s.scrollTick)
  const pitchScrollPx = useViewStore((s) => s.pitchScrollPx)
  const layout = useViewStore((s) => s.canvasLayout)

  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  // What the user is typing, until Enter or blur commits it; null shows the real value.
  const [draft, setDraft] = useState<string | null>(null)
  // Mirrors the draft synchronously: Enter and Escape blur the field inside their own
  // key handler, before React re-renders, and the blur must not see a stale draft.
  const draftRef = useRef<string | null>(null)
  const changeDraft = (next: string | null): void => {
    draftRef.current = next
    setDraft(next)
  }

  const chosen = new Set(selection)
  const notes = (project?.tracks.flatMap((t) => t.notes) ?? []).filter((n) => chosen.has(n.id))
  const visible = notes.length > 0 && !gestureActive && project !== null && layout !== null

  // Measured so the anchor can keep the whole strip inside the area; its text changes
  // width as the velocity and length do, so it is watched rather than read once.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = (): void => {
      const next = { width: el.offsetWidth, height: el.offsetHeight }
      setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => {
      observer.disconnect()
    }
  }, [visible])

  if (!visible) return null

  const view = viewParams({ orientation, pxPerTick, scrollTick, pitchScrollPx }, layout)
  const anchor = stripAnchor(
    view,
    notes.map((n) => noteRect(view, n)),
    size,
    view.viewport,
  )

  const first = notes[0]
  const shared = first && notes.every((n) => n.velocity === first.velocity) ? first.velocity : null
  const shown = shared === null ? 'mixed' : String(shared)
  const lengthText = describeSelectionLength(
    notes.map((n) => n.durationTicks),
    farTimeStep(project, selection),
  )

  const commit = (): void => {
    const typed = draftRef.current?.trim()
    changeDraft(null)
    if (typed === undefined || typed === '') return
    const value = Number(typed)
    // Anything that isn't a number reverts to the shown value without an edit.
    if (!Number.isFinite(value)) return
    const velocity = Math.min(MAX_VELOCITY, Math.max(MIN_VELOCITY, Math.round(value)))
    if (velocity !== shared) performEdit(setVelocity, { noteIds: selection, velocity })
  }
  const nudge = (delta: number): void => {
    changeDraft(null)
    performEdit(changeVelocityBy, { noteIds: selection, delta })
  }

  return (
    <div
      ref={ref}
      className={styles.strip}
      style={{ left: layout.noteArea.x + anchor.x, top: layout.noteArea.y + anchor.y }}
      data-testid="selection-strip"
    >
      <label className={styles.velocity}>
        <span className={styles.label}>Velocity</span>
        <input
          className={styles.input}
          inputMode="numeric"
          spellCheck={false}
          value={draft ?? shown}
          onFocus={(e) => {
            e.currentTarget.select()
          }}
          onChange={(e) => {
            changeDraft(e.currentTarget.value)
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur()
            } else if (e.key === 'Escape') {
              changeDraft(null)
              e.currentTarget.blur()
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              nudge(e.key === 'ArrowUp' ? 1 : -1)
            }
          }}
        />
      </label>
      <div className={styles.steppers}>
        <button
          type="button"
          className={styles.step}
          title="Velocity up"
          aria-label="Velocity up"
          onClick={() => {
            nudge(1)
          }}
        >
          ▲
        </button>
        <button
          type="button"
          className={styles.step}
          title="Velocity down"
          aria-label="Velocity down"
          onClick={() => {
            nudge(-1)
          }}
        >
          ▼
        </button>
      </div>
      <span className={styles.length} data-testid="selection-length">
        {lengthText}
      </span>
    </div>
  )
}

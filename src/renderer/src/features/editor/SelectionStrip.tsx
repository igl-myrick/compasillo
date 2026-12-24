// Floats beside the selection with its velocity and length. It follows the selection and
// the view through narrow store subscriptions, never the draw loop.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LIMITS } from '@shared/constants'
import type { Note } from '../../model/types'
import { changeVelocityBy, setVelocity } from '../../model/commands/notes'
import { describeSelectionLength } from '../../render/durations'
import { noteRect } from '../../render/transform'
import { viewParams } from '../../render/viewport'
import { useReportTyping } from '../../state/document-store'
import { performEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import { runCommand } from '../../app/app-commands'
import { useTooltip } from '../../components/Button'
import type { CommandId } from '@shared/shortcuts'
import type { Hand } from '../../model/types'
import { farTimeStep } from './nudge'
import { SplitPopover } from './SplitPopover'
import { stripAnchor } from './strip-position'
import styles from './SelectionStrip.module.css'

const [MIN_VELOCITY, MAX_VELOCITY] = LIMITS.velocity

const HAND_BUTTONS: ReadonlyArray<{
  hand: Hand
  text: string
  label: string
  command: CommandId
  className: string
}> = [
  { hand: 'left', text: 'L', label: 'Left hand', command: 'hand.set.left', className: 'left' },
  { hand: 'right', text: 'R', label: 'Right hand', command: 'hand.set.right', className: 'right' },
  { hand: null, text: '–', label: 'Unassigned', command: 'hand.set.unassigned', className: 'none' },
]

/** One of the strip's hand buttons, pressed when every selected note has that hand. */
function HandButton({
  button,
  pressed,
}: {
  button: (typeof HAND_BUTTONS)[number]
  pressed: boolean
}): React.JSX.Element {
  const tooltip = useTooltip(button.label, button.command)
  return (
    <button
      type="button"
      className={[styles.hand, styles[button.className], pressed ? styles.pressed : '']
        .filter(Boolean)
        .join(' ')}
      aria-label={button.label}
      aria-pressed={pressed}
      title={tooltip}
      onClick={() => {
        runCommand(button.command)
      }}
    >
      {button.text}
    </button>
  )
}

const sharedVelocity = (notes: readonly Note[]): number | null => {
  const first = notes[0]
  return first && notes.every((n) => n.velocity === first.velocity) ? first.velocity : null
}

const selectedNotes = (): Note[] => {
  const chosen = new Set(useSelectionStore.getState().selection)
  const all = useProjectStore.getState().project?.tracks.flatMap((t) => t.notes) ?? []
  return all.filter((n) => chosen.has(n.id))
}

const clampVelocity = (value: number): number =>
  Math.min(MAX_VELOCITY, Math.max(MIN_VELOCITY, Math.round(value)))

/** The number typed in the velocity field, or null when it holds none. */
const typedVelocity = (text: string | null): number | null => {
  const typed = text?.trim()
  if (!typed) return null
  const value = Number(typed)
  return Number.isFinite(value) ? clampVelocity(value) : null
}

/**
 * Applies what was typed in the velocity field. Reads the stores when called rather than
 * closing over render values, because it also runs from a document-level listener that
 * fires before the canvas can change the selection.
 */
const commitVelocity = (typedText: string | null): void => {
  const velocity = typedVelocity(typedText)
  // Anything that isn't a number reverts to the shown value without an edit.
  if (velocity === null) return
  const noteIds = useSelectionStore.getState().selection
  if (velocity !== sharedVelocity(selectedNotes())) {
    performEdit(setVelocity, { noteIds, velocity })
  }
}

/**
 * Gate: the strip's body only mounts when something is selected and no drag is running,
 * so the per-pointermove selection changes of a box select re-render nothing here.
 */
export function SelectionStrip(): React.JSX.Element | null {
  const gestureActive = useUiStore((s) => s.gestureActive)
  const hasSelection = useSelectionStore((s) => s.selection.length > 0)
  return hasSelection && !gestureActive ? <SelectionStripBody /> : null
}

function SelectionStripBody(): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  const selection = useSelectionStore((s) => s.selection)
  const orientation = useViewStore((s) => s.orientation)
  const pxPerTick = useViewStore((s) => s.pxPerTick)
  const scrollTick = useViewStore((s) => s.scrollTick)
  const pitchScrollPx = useViewStore((s) => s.pitchScrollPx)
  const layout = useViewStore((s) => s.canvasLayout)
  const split = useUiStore((s) => s.split)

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

  useReportTyping(draft !== null)

  const chosen = new Set(selection)
  const notes = (project?.tracks.flatMap((t) => t.notes) ?? []).filter((n) => chosen.has(n.id))
  const visible = notes.length > 0 && project !== null && layout !== null

  // A press anywhere outside the strip applies a typed value first. Pressing the canvas
  // hides the strip before the field loses focus, so blur alone would drop the draft, and
  // this runs in the capture phase, before the canvas can change the selection.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent): void => {
      if (draftRef.current === null) return
      if (e.target instanceof Node && ref.current?.contains(e.target)) return
      const typed = draftRef.current
      changeDraft(null)
      commitVelocity(typed)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  })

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

  const shared = sharedVelocity(notes)
  const shown = shared === null ? 'mixed' : String(shared)
  const lengthText = describeSelectionLength(
    notes.map((n) => n.durationTicks),
    farTimeStep(project, selection),
  )

  const commit = (): void => {
    const typed = draftRef.current
    changeDraft(null)
    commitVelocity(typed)
  }
  const nudge = (delta: number): void => {
    const typed = typedVelocity(draftRef.current)
    changeDraft(null)
    // A number still being typed is where the step starts, in one undo step.
    if (typed !== null) {
      performEdit(setVelocity, { noteIds: selection, velocity: clampVelocity(typed + delta) })
    } else {
      performEdit(changeVelocityBy, { noteIds: selection, delta })
    }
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
      <span className={styles.hands} role="group" aria-label="Hand">
        {HAND_BUTTONS.map((b) => (
          <HandButton
            key={b.className}
            button={b}
            pressed={notes.every((n) => n.hand === b.hand)}
          />
        ))}
      </span>
      <button
        type="button"
        className={styles.split}
        aria-expanded={split !== null}
        onClick={() => {
          runCommand('notes.split')
        }}
      >
        Split…
      </button>
      {split && <SplitPopover pitch={split.pitch} />}
    </div>
  )
}

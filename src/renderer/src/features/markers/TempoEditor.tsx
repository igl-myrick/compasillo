import { useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/Button'
import { Glyph } from '../../components/Glyph'
import { Popover } from '../../components/Popover'
import { addTempoChange, changeTempoChange } from '../../model/commands/markers'
import type { Meter, Project } from '../../model/types'
import { displayTempo } from '../../render/music-text'
import { performEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useUiStore, type MarkerPopover } from '../../state/ui-store'
import { removeMarker } from './marker-actions'
import { positionText } from './position-text'
import { createTapTempo } from './tap-tempo'
import { parseTempoDraft, stepTempo } from './tempo-draft'
import styles from './MarkerEditor.module.css'

/** An editor popover; this one is opened with kind 'tempo'. */
type TempoPopover = Extract<MarkerPopover, { existing: boolean }>

const close = (): void => {
  useUiStore.getState().closeMarkerPopover()
}

const inForce = <T extends { tick: number }>(list: readonly T[], tick: number): T | undefined =>
  list.findLast((m) => m.tick <= tick) ?? list[0]

/** The unit follows the meter in force at the tick (D6). */
const meterAt = (project: Project, tick: number): Meter =>
  inForce(project.meterChanges, tick) ?? { numerator: 4, denominator: 4 }

// Selects the number on open, so typing replaces it.
const selectOnMount = (el: HTMLInputElement | null): void => {
  if (el)
    queueMicrotask(() => {
      el.select()
    })
}

/** The tempo editor (UI_SPEC §7.2). It edits in the displayed unit and stores quarter notes. */
export function TempoEditor({ popover }: { popover: TempoPopover }): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  const { tick, existing, anchor } = popover
  const meter = project ? meterAt(project, tick) : null
  const startBpm = project ? (inForce(project.tempoChanges, tick)?.bpm ?? 120) : 120
  const shown = meter ? displayTempo(startBpm, meter) : null
  const [text, setText] = useState(() => (shown ? String(shown.value) : ''))
  const tapper = useRef<ReturnType<typeof createTapTempo> | null>(null)
  if (!project || !meter || !shown) return null

  const result = parseTempoDraft(text, meter, startBpm)
  const title = `Tempo · ${positionText(project.meterChanges, tick)}`

  const apply = (): void => {
    if (!result.ok) return
    const done = performEdit(existing ? changeTempoChange : addTempoChange, {
      tick,
      bpm: result.bpm,
    })
    if (done.ok) close()
  }
  const step = (delta: number): void => {
    setText((t) => stepTempo(t, delta, meter))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      e.stopPropagation()
      apply()
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      // Kept from the editor, where arrows move the selected notes.
      e.preventDefault()
      e.stopPropagation()
      step((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1))
    }
  }

  return (
    <Popover anchor={anchor} label={title} title={title} onClose={close} autoFocus>
      <div className={styles.body} onKeyDown={onKeyDown}>
        <div className={styles.tempoRow}>
          <span className={styles.unit}>
            <Glyph name={shown.unit.glyph} dotted={shown.unit.dotted} size={30} />
          </span>
          <span className={styles.equals}>=</span>
          <input
            ref={selectOnMount}
            className={styles.number}
            aria-label="Tempo"
            inputMode="decimal"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
            }}
          />
          <span className={styles.steppers}>
            <button
              type="button"
              className={styles.step}
              aria-label="Faster"
              title="Faster"
              onClick={() => {
                step(1)
              }}
            >
              ▲
            </button>
            <button
              type="button"
              className={styles.step}
              aria-label="Slower"
              title="Slower"
              onClick={() => {
                step(-1)
              }}
            >
              ▼
            </button>
          </span>
        </div>
        <div className={styles.tapRow}>
          <Button
            className={styles.tap}
            onClick={() => {
              tapper.current ??= createTapTempo(() => performance.now())
              const tapped = tapper.current.tap()
              if (tapped !== null) setText(stepTempo(String(tapped), 0, meter))
            }}
          >
            Tap
          </Button>
        </div>
      </div>
      <div className={styles.footer}>
        {existing && tick !== 0 && (
          <Button
            variant="ghost"
            className={styles.remove}
            onClick={() => {
              if (removeMarker('tempo', tick).ok) close()
            }}
          >
            Remove
          </Button>
        )}
        <span className={styles.spacer} />
        {!result.ok && (
          <span className={styles.reason} role="status">
            {result.reason}
          </span>
        )}
        <Button onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={!result.ok} onClick={apply}>
          Apply
        </Button>
      </div>
    </Popover>
  )
}

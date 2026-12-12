import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { METER_DENOMINATORS } from '@shared/constants'
import type { Meter } from '../../model/types'
import { formatMeter } from '../../render/music-text'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Segmented } from '../../components/Segmented'
import {
  COMMON_METERS,
  draftFromMeter,
  groupBackspace,
  groupDisplay,
  groupInput,
  groupTotal,
  parseMeterDraft,
  type Denominator,
  type MeterDraft,
} from './meter-input'
import styles from './MeterEditor.module.css'

type Props = {
  initial: Meter
  title: string
  onApply: (meter: Meter) => void
  onCancel: () => void
  /**
   * Only when editing an existing change, never on measure 1. Returns why the change
   * couldn't be removed (a marker collision, D11), or null.
   */
  onRemove?: () => string | null
  /**
   * Why a valid meter still can't be applied here (a marker collision, D11), checked
   * live on every change; null when it can.
   */
  refusalFor?: (meter: Meter) => string | null
}

type Mode = MeterDraft['mode']

// Instead of autoFocus, which runs before the dialog opens and loses focus to it.
const focusOnMount = (el: HTMLInputElement | null): void => {
  if (el)
    queueMicrotask(() => {
      el.focus()
    })
}

/** UI_SPEC §7.3. */
export function MeterEditor({
  initial,
  title,
  onApply,
  onCancel,
  onRemove,
  refusalFor,
}: Props): React.JSX.Element {
  const [draft, setDraft] = useState<MeterDraft>(() => draftFromMeter(initial))
  const result = parseMeterDraft(draft)
  const total = draft.mode === 'group' ? groupTotal(draft) : null
  const reason = result.ok ? (refusalFor?.(result.meter) ?? null) : result.reason
  // Shown until the draft changes, so a refused Remove is never silent.
  const [removeReason, setRemoveReason] = useState<string | null>(null)
  const shown = removeReason ?? reason

  const apply = (): void => {
    if (result.ok && reason === null) onApply(result.meter)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'Enter' || e.target instanceof HTMLButtonElement) return
    e.preventDefault()
    apply()
  }

  const update = (patch: Partial<MeterDraft>): void => {
    setRemoveReason(null)
    setDraft((d) => ({ ...d, ...patch }))
  }

  return (
    <Dialog
      title={title}
      onClose={onCancel}
      width={360}
      footer={
        <div className={styles.footer}>
          {/* A line of its own: beside the buttons a collision message wrapped into a
              narrow column that was easy to miss. */}
          {shown !== null && (
            <div className={styles.reason} role="status">
              {shown}
            </div>
          )}
          <div className={styles.buttons}>
            {onRemove && (
              <Button
                variant="ghost"
                className={styles.remove}
                onClick={() => {
                  setRemoveReason(onRemove())
                }}
              >
                Remove
              </Button>
            )}
            <span className={styles.spacer} />
            <Button onClick={onCancel}>Cancel</Button>
            <Button variant="primary" disabled={reason !== null} onClick={apply}>
              Apply
            </Button>
          </div>
        </div>
      }
    >
      <div className={styles.layout} onKeyDown={onKeyDown}>
        <div className={styles.left}>
          <Segmented<Mode>
            ariaLabel="Meter type"
            value={draft.mode}
            onChange={(mode) => {
              update({ mode })
            }}
            options={[
              { value: 'number', label: 'Number' },
              { value: 'group', label: 'Group' },
            ]}
          />
          <div className={styles.signature}>
            {draft.mode === 'number' ? (
              <input
                className={styles.numerator}
                aria-label="Top number"
                inputMode="numeric"
                maxLength={2}
                ref={focusOnMount}
                value={draft.numeratorText}
                onChange={(e) => {
                  update({ numeratorText: e.target.value.replace(/\D/g, '') })
                }}
              />
            ) : (
              <GroupField
                raw={draft.groupRaw}
                onChange={(groupRaw) => {
                  update({ groupRaw })
                }}
              />
            )}
            <div className={styles.bar} />
            <Segmented<`${Denominator}`>
              ariaLabel="Bottom number"
              className={styles.denominators}
              value={String(draft.denominator) as `${Denominator}`}
              onChange={(d) => {
                update({ denominator: Number(d) as Denominator })
              }}
              options={METER_DENOMINATORS.map((d) => ({
                value: String(d) as `${Denominator}`,
                label: String(d),
              }))}
            />
          </div>
          {draft.mode === 'group' && (
            <div className={styles.hint}>{total === null ? ' ' : `= ${String(total)}`}</div>
          )}
        </div>
        <div className={styles.right}>
          <div className={styles.label} id="common-meters">
            Common
          </div>
          <div className={styles.common} role="group" aria-labelledby="common-meters">
            {COMMON_METERS.map((meter) => (
              <button
                key={formatMeter(meter)}
                type="button"
                className={styles.commonButton}
                onClick={() => {
                  setRemoveReason(null)
                  setDraft(draftFromMeter(meter))
                }}
              >
                {formatMeter(meter)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  )
}

type InputEventLike = InputEvent & { dataTransfer: DataTransfer | null }

/**
 * The group field shows "2+2+3" for typed "223". Every edit is routed through the
 * group rules and lands at the end of the field.
 */
function GroupField({
  raw,
  onChange,
}: {
  raw: string
  onChange: (raw: string) => void
}): React.JSX.Element {
  const ref = useRef<HTMLInputElement>(null)
  const rawRef = useRef(raw)
  const onChangeRef = useRef(onChange)
  useLayoutEffect(() => {
    rawRef.current = raw
    onChangeRef.current = onChange
  })
  const display = groupDisplay(raw)

  useEffect(() => {
    const input = ref.current
    if (!input) return
    input.focus()
    const onBeforeInput = (event: Event): void => {
      const e = event as InputEventLike
      e.preventDefault()
      const current = rawRef.current
      const allSelected =
        input.value.length > 0 &&
        input.selectionStart === 0 &&
        input.selectionEnd === input.value.length
      if (e.inputType.startsWith('insert')) {
        const text = e.data ?? e.dataTransfer?.getData('text/plain') ?? ''
        const base = allSelected ? '' : current
        onChangeRef.current(Array.from(text).reduce((r, ch) => groupInput(r, ch), base))
      } else if (e.inputType.startsWith('delete')) {
        onChangeRef.current(allSelected ? '' : groupBackspace(current))
      }
    }
    input.addEventListener('beforeinput', onBeforeInput)
    return () => {
      input.removeEventListener('beforeinput', onBeforeInput)
    }
  }, [])

  // Keep the caret, and the view, at the end after every change. The value is set by
  // code rather than typed, so the browser doesn't scroll to the caret by itself.
  useLayoutEffect(() => {
    const input = ref.current
    if (input && document.activeElement === input) {
      input.setSelectionRange(display.length, display.length)
      input.scrollLeft = input.scrollWidth
    }
  }, [display])

  return (
    <input
      ref={ref}
      className={styles.numerator}
      aria-label="Beat groups"
      inputMode="numeric"
      value={display}
      onChange={() => undefined}
    />
  )
}

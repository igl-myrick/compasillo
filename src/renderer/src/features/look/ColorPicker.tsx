import {
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type PointerEvent,
  type Ref,
} from 'react'
import { Button } from '../../components/Button'
import { Popover } from '../../components/Popover'
import type { Rect } from '../../render/transform'
import { hexToHsv, hsvToHex, normalizeHex, type Hsv } from './color-math'
import { COLOR_PRESETS } from './presets'
import styles from './ColorPicker.module.css'

export const PICKER_WIDTH = 236

const STEP = 0.01
const BIG_STEP = 0.1

const unit = (v: number): number => Math.min(1, Math.max(0, v))
const percent = (v: number): string => `${String(Math.round(v * 100))}%`

type Props = {
  /** The hand, e.g. "Left hand". */
  label: string
  /** The hand's color as shown now, a preview included. */
  color: string
  anchor: Rect
  trigger: HTMLElement
  /** While dragging or holding an arrow key; null drops the preview. */
  onPreview: (color: string | null) => void
  /** One undo step; null goes back to the app's default. */
  onCommit: (color: string | null) => void
  onClose: () => void
}

/** The hand color picker (UI_SPEC §8.2). */
export function ColorPicker({
  label,
  color,
  anchor,
  trigger,
  onPreview,
  onCommit,
  onClose,
}: Props): React.JSX.Element {
  // The position last picked here. A gray has no hue and black no saturation, so
  // working from the hex alone would make the handles jump. It gives way when the
  // color changes some other way, e.g. by undo.
  const [picked, setPicked] = useState<Hsv | null>(null)
  const hsv = picked && hsvToHex(picked) === color ? picked : hexToHsv(color)
  const pending = useRef<string | null>(null)
  const square = useRef<HTMLDivElement>(null)
  const onPreviewRef = useRef(onPreview)
  useEffect(() => {
    onPreviewRef.current = onPreview
  })

  useEffect(() => {
    // Closing in the middle of a drag keeps the color the project has.
    return () => {
      onPreviewRef.current(null)
    }
  }, [])

  const preview = (next: Hsv): void => {
    pending.current = hsvToHex(next)
    setPicked(next)
    onPreview(pending.current)
  }
  const commit = (): void => {
    if (pending.current !== null) onCommit(pending.current)
    pending.current = null
  }
  const cancel = (): void => {
    pending.current = null
    onPreview(null)
  }

  return (
    <Popover
      anchor={anchor}
      label={`${label} color`}
      title={label}
      trigger={trigger}
      // The arrow keys work on the color at once, not on the selected notes.
      autoFocus
      focusRef={square}
      onClose={() => {
        // Closing moves the focus, which would otherwise commit an unfinished drag.
        cancel()
        onClose()
      }}
    >
      <div className={styles.body} style={{ width: PICKER_WIDTH }}>
        <DragSurface
          areaRef={square}
          aria-label="Saturation and brightness"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hsv.v * 100)}
          aria-valuetext={`Saturation ${percent(hsv.s)}, brightness ${percent(hsv.v)}`}
          className={styles.square}
          style={{ backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }}
          onPoint={(x, y) => {
            preview({ h: hsv.h, s: x, v: 1 - y })
          }}
          onStep={(dx, dy) => {
            preview({ h: hsv.h, s: unit(hsv.s + dx), v: unit(hsv.v + dy) })
          }}
          onEnd={commit}
          onCancel={cancel}
        >
          <span
            className={styles.dot}
            style={{ left: percent(hsv.s), top: percent(1 - hsv.v), background: color }}
          />
        </DragSurface>
        <DragSurface
          aria-label="Hue"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(hsv.h)}
          className={styles.hue}
          onPoint={(x) => {
            preview({ ...hsv, h: x * 360 })
          }}
          onStep={(dx, dy) => {
            preview({ ...hsv, h: unit(hsv.h / 360 + dx + dy) * 360 })
          }}
          onEnd={commit}
          onCancel={cancel}
        >
          <span className={styles.bar} style={{ left: percent(hsv.h / 360) }} />
        </DragSurface>
        <div className={styles.presets} role="group" aria-label="Presets">
          {COLOR_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={styles.preset}
              style={{ background: preset }}
              aria-label={preset}
              aria-pressed={preset === color}
              onClick={() => {
                onCommit(preset)
              }}
            />
          ))}
        </div>
        <div className={styles.hexRow}>
          <HexField color={color} onCommit={onCommit} />
          <Button
            onClick={() => {
              onCommit(null)
            }}
          >
            Default
          </Button>
        </div>
      </div>
    </Popover>
  )
}

type DragSurfaceProps = Pick<
  HTMLAttributes<HTMLDivElement>,
  | 'aria-label'
  | 'aria-valuemin'
  | 'aria-valuemax'
  | 'aria-valuenow'
  | 'aria-valuetext'
  | 'className'
  | 'style'
  | 'children'
> & {
  areaRef?: Ref<HTMLDivElement>
  /** The pointer's place in the box, each from 0 to 1. */
  onPoint: (x: number, y: number) => void
  /** An arrow key: right and up are positive. */
  onStep: (dx: number, dy: number) => void
  /** The drag or the held key ended. */
  onEnd: () => void
  onCancel: () => void
}

/** A box that is dragged in or nudged with the arrow keys: the square and the hue strip. */
function DragSurface({
  areaRef,
  onPoint,
  onStep,
  onEnd,
  onCancel,
  ...rest
}: DragSurfaceProps): React.JSX.Element {
  const point = (e: PointerEvent<HTMLDivElement>): void => {
    const box = e.currentTarget.getBoundingClientRect()
    onPoint(unit((e.clientX - box.left) / box.width), unit((e.clientY - box.top) / box.height))
  }
  return (
    <div
      {...rest}
      ref={areaRef}
      role="slider"
      tabIndex={0}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        point(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e)
      }}
      onPointerUp={onEnd}
      onPointerCancel={onCancel}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return
        const step = e.shiftKey ? BIG_STEP : STEP
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
        const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0
        if (dx === 0 && dy === 0) return
        e.preventDefault()
        onStep(dx, dy)
      }}
      // A held key is one change, like a drag.
      onKeyUp={onEnd}
      onBlur={onEnd}
    />
  )
}

/** Enter applies; anything else typed is dropped on leaving. */
function HexField({
  color,
  onCommit,
}: {
  color: string
  onCommit: (color: string) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const typed = draft === null ? color : normalizeHex(draft)
  return (
    <label className={styles.hexLabel}>
      Hex
      <input
        className={styles.hex}
        spellCheck={false}
        maxLength={9}
        value={draft ?? color}
        aria-invalid={typed === null}
        onChange={(e) => {
          setDraft(e.target.value)
        }}
        onBlur={() => {
          setDraft(null)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || typed === null) return
          onCommit(typed)
          // Hands Undo back to the arrangement.
          e.currentTarget.blur()
        }}
      />
    </label>
  )
}

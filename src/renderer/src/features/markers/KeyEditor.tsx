import { inForce } from '../../model/time/changes'
import { useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/Button'
import { Popover } from '../../components/Popover'
import { Segmented } from '../../components/Segmented'
import { addKeyChange, changeKeyChange } from '../../model/commands/markers'
import { displayTonic } from '../../model/keys'
import type { Key } from '../../model/types'
import { signatureLabel, splitAccidentals } from '../../render/music-text'
import { performEdit, tryEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useUiStore, type MarkerPopover } from '../../state/ui-store'
import { keyButtons } from './key-buttons'
import { LabelText } from './LabelText'
import { removeMarker } from './marker-actions'
import { markerRefusalMessage } from './marker-refusal'
import styles from './MarkerEditor.module.css'

type EditorPopover = Extract<MarkerPopover, { existing: boolean }>
type Mode = Key['mode']

const close = (): void => {
  useUiStore.getState().closePanel('marker')
}

/** The key editor (UI_SPEC §7.4): a grid of keys per mode, same index = relative key. */
export function KeyEditor({ popover }: { popover: EditorPopover }): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  const { tick, measure, existing, anchor } = popover
  // The key in force here, which an import may have made a 7-sharp or 7-flat one.
  const current = (project && inForce(project.keyChanges, tick)) ?? null
  const [mode, setMode] = useState<Mode>(current?.mode ?? 'major')
  const [index, setIndex] = useState(() => {
    if (!current) return 0
    const i = keyButtons(current.mode, current).findIndex((b) => b.tonic === current.tonic)
    return Math.max(0, i)
  })
  if (!project) return null

  const buttons = keyButtons(mode, current)
  const chosen = buttons[index] ?? buttons[0]
  const key: Key | null = chosen ? { tonic: chosen.tonic, mode } : null
  const command = existing ? changeKeyChange : addKeyChange
  const result = key ? tryEdit(command, { tick, key }) : null
  const reason = result ? markerRefusalMessage(project, result) : null
  const title = `Key · measure ${String(measure)}`

  const apply = (): void => {
    if (!key || reason !== null) return
    if (performEdit(command, { tick, key }).ok) close()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'Enter' || e.target instanceof HTMLButtonElement) return
    e.preventDefault()
    e.stopPropagation()
    apply()
  }

  return (
    <Popover anchor={anchor} label={title} title={title} onClose={close} autoFocus>
      <div className={styles.body} onKeyDown={onKeyDown}>
        <Segmented<Mode>
          ariaLabel="Mode"
          className={styles.mode}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'major', label: 'Major' },
            { value: 'minor', label: 'Minor' },
          ]}
        />
        <div className={styles.keys} role="group" aria-label="Key">
          {buttons.map((b, i) => {
            const name = displayTonic(b.tonic)
            const count = signatureLabel(b.signature)
            return (
              <button
                key={`${b.tonic}-${String(b.extra)}`}
                type="button"
                className={styles.key}
                aria-label={`${name} ${count}`}
                aria-pressed={i === index}
                onClick={() => {
                  setIndex(i)
                }}
              >
                <span className={styles.keyName}>
                  <LabelText parts={splitAccidentals(name)} size={13} />
                </span>
                <span className={styles.keyCount}>
                  <LabelText parts={splitAccidentals(count)} size={10} />
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <div className={styles.footer}>
        {existing && tick !== 0 && (
          <Button
            variant="ghost"
            className={styles.remove}
            onClick={() => {
              if (removeMarker('key', tick).ok) close()
            }}
          >
            Remove
          </Button>
        )}
        <span className={styles.spacer} />
        {reason !== null && (
          <span className={styles.reason} role="status">
            {reason}
          </span>
        )}
        <Button onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={reason !== null || !key} onClick={apply}>
          Apply
        </Button>
      </div>
    </Popover>
  )
}

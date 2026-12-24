import { useState } from 'react'
import { Popover } from '../../components/Popover'
import { changeParts } from '../../render/markers'
import { useProjectStore } from '../../state/project-store'
import { useUiStore, type MarkerPopover } from '../../state/ui-store'
import { tabHover } from './hover-close'
import { LabelText } from './LabelText'
import { changesAt, MARKER_KINDS, removeMarker, type MarkerKind } from './marker-actions'
import { markerRefusalMessage } from './marker-refusal'
import styles from './TabPopup.module.css'

const NAMES: Record<MarkerKind, string> = { tempo: 'tempo', meter: 'meter', key: 'key' }
const KIND_LABELS: Record<MarkerKind, string> = { tempo: 'Tempo', meter: 'Meter', key: 'Key' }
const ADD_LABELS: Record<MarkerKind, string> = {
  tempo: '+ Tempo change',
  meter: '+ Meter change',
  key: '+ Key change',
}

type TabPopover = Extract<MarkerPopover, { kind: 'tab' }>

const close = (): void => {
  useUiStore.getState().closeMarkerPopover()
}

/** The tab popup (UI_SPEC §7.1): this measure's changes first, then the ones it could add. */
export function TabPopup({ popover }: { popover: TabPopover }): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  // Why the last ✕ changed nothing (D11): a removal can re-bar markers onto each other.
  const [refusal, setRefusal] = useState<string | null>(null)
  if (!project) return null
  const { tick, measure, anchor } = popover
  const changes = changesAt(project, tick)
  const present = MARKER_KINDS.filter((k) => changes[k] !== undefined)
  const missing = MARKER_KINDS.filter((k) => changes[k] === undefined)

  const openEditor = (kind: MarkerKind, existing: boolean): void => {
    tabHover.disarm()
    useUiStore.getState().openMarkerPopover({ kind, tick, measure, existing, anchor })
  }

  return (
    <Popover
      anchor={anchor}
      label={`Measure ${String(measure)}`}
      onClose={close}
      onPointerEnter={() => {
        tabHover.enter('popup')
      }}
      onPointerLeave={() => {
        tabHover.leave('popup')
      }}
    >
      <div className={styles.title}>Measure {measure}</div>
      <ul className={styles.list}>
        {present.map((kind) => (
          <li key={kind} className={styles.change}>
            <span className={styles.kind}>{KIND_LABELS[kind]}</span>
            <span className={styles.value}>
              <LabelText parts={changeParts(project, tick, kind)} />
            </span>
            <span className={styles.actions}>
              <button
                type="button"
                className={styles.icon}
                aria-label={`Edit ${NAMES[kind]} change`}
                title={`Edit ${NAMES[kind]} change`}
                onClick={() => {
                  openEditor(kind, true)
                }}
              >
                ✎
              </button>
              {tick !== 0 && (
                <button
                  type="button"
                  className={styles.icon}
                  aria-label={`Remove ${NAMES[kind]} change`}
                  title={`Remove ${NAMES[kind]} change`}
                  onClick={() => {
                    setRefusal(markerRefusalMessage(project, removeMarker(kind, tick)))
                  }}
                >
                  ✕
                </button>
              )}
            </span>
          </li>
        ))}
        {missing.map((kind) => (
          <li key={kind}>
            <button
              type="button"
              className={styles.add}
              onClick={() => {
                openEditor(kind, false)
              }}
            >
              {ADD_LABELS[kind]}
            </button>
          </li>
        ))}
      </ul>
      {refusal !== null && (
        <div className={styles.refusal} role="status">
          {refusal}
        </div>
      )}
    </Popover>
  )
}

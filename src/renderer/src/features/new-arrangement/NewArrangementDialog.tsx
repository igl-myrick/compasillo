import { useState, type KeyboardEvent } from 'react'
import { createProject } from '../../model/factory'
import { displayTonic } from '../../model/keys'
import type { Key, Layout, Meter } from '../../model/types'
import {
  KEY_CHOICES,
  displayTempo,
  formatMeter,
  signatureLabel,
  splitAccidentals,
  type NoteValue,
} from '../../render/music-text'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Glyph } from '../../components/Glyph'
import { Segmented } from '../../components/Segmented'
import { Select } from '../../components/Select'
import { TextField } from '../../components/TextField'
import { useProjectStore } from '../../state/project-store'
import { randomId } from '../../state/ids'
import { useViewStore } from '../../state/view-store'
import { useUiStore } from '../../state/ui-store'
import { MeterEditor } from '../meter-editor/MeterEditor'
import {
  QUICK_METERS,
  initialDraft,
  validateDraft,
  withMeter,
  withTempoText,
  type NewArrangementDraft,
} from './draft'
import styles from './NewArrangementDialog.module.css'

const MORE = 'more'

const NOTE_NAMES: Record<NoteValue['glyph'], string> = {
  whole: 'whole note',
  half: 'half note',
  quarter: 'quarter note',
  eighth: 'eighth note',
  sixteenth: 'sixteenth note',
}

const noteValueName = (v: NoteValue): string =>
  `${v.dotted ? 'Dotted ' : ''}${v.dotted ? NOTE_NAMES[v.glyph] : NOTE_NAMES[v.glyph].replace(/^./, (c) => c.toUpperCase())}`

const sameMeter = (a: Meter, b: Meter): boolean => formatMeter(a) === formatMeter(b)

/** Text with ♯ and ♭ drawn as vector glyphs. */
function MusicText({ text }: { text: string }): React.JSX.Element {
  return (
    <>
      {splitAccidentals(text).map((part, i) =>
        'glyph' in part ? (
          <Glyph key={i} name={part.glyph} size={14} />
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  )
}

const keyText = (tonic: string, signature: number): string =>
  `${displayTonic(tonic)} ${signatureLabel(signature)}`

/** UI_SPEC §5.1. */
export function NewArrangementDialog(): React.JSX.Element {
  const [draft, setDraft] = useState<NewArrangementDraft>(initialDraft)
  const [meterEditorOpen, setMeterEditorOpen] = useState(false)
  const result = validateDraft(draft)

  const close = (): void => {
    useUiStore.getState().closeDialog()
  }

  const create = (): void => {
    if (!result.ok) return
    const project = createProject(result.options, randomId)
    useProjectStore.getState().openProject(project)
    useViewStore.getState().resetForProject(project)
    const ui = useUiStore.getState()
    ui.closeDialog()
    ui.setScreen('editor')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.target instanceof HTMLButtonElement) return
    e.preventDefault()
    create()
  }

  const update = (patch: Partial<NewArrangementDraft>): void => {
    setDraft((d) => ({ ...d, ...patch }))
  }

  const isQuick = QUICK_METERS.some((m) => sameMeter(m, draft.meter))
  const meterValue = isQuick ? formatMeter(draft.meter) : MORE
  const moreLabel = isQuick ? 'More…' : formatMeter(draft.meter)

  const mode = draft.key.mode
  const choices = KEY_CHOICES[mode]
  const keyIndex = Math.max(
    0,
    choices.findIndex((k) => k.tonic === draft.key.tonic),
  )

  const tempo = displayTempo(120, draft.meter).unit

  return (
    <Dialog
      title="New arrangement"
      onClose={close}
      width={560}
      className={styles.dialog}
      footer={
        <>
          {!result.ok && (
            <span className={styles.reason} role="status">
              {result.reason}
            </span>
          )}
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!result.ok} onClick={create}>
            Create
          </Button>
        </>
      }
    >
      <div className={styles.grid} onKeyDown={onKeyDown}>
        <TextField
          className={styles.full}
          label="Title"
          autoSelect
          value={draft.title}
          onChange={(e) => {
            update({ title: e.target.value })
          }}
        />
        <TextField
          label="Composer"
          value={draft.composer}
          onChange={(e) => {
            update({ composer: e.target.value })
          }}
        />
        <TextField
          label="Arranger"
          value={draft.arranger}
          onChange={(e) => {
            update({ arranger: e.target.value })
          }}
        />

        <Field label="Keyboard" className={styles.full}>
          <Segmented<`${Layout}`>
            ariaLabel="Keyboard"
            value={String(draft.layout) as `${Layout}`}
            onChange={(v) => {
              update({ layout: Number(v) as Layout })
            }}
            options={[
              {
                value: '61',
                label: <LayoutLabel keys="61" range="C2–C7" />,
                ariaLabel: '61 C2–C7',
              },
              {
                value: '88',
                label: <LayoutLabel keys="88" range="A0–C8" />,
                ariaLabel: '88 A0–C8',
              },
              {
                value: '128',
                label: <LayoutLabel keys="128" range="Extended" />,
                ariaLabel: '128 Extended',
              },
            ]}
          />
        </Field>

        <Field label="Meter">
          <Segmented<string>
            ariaLabel="Meter"
            value={meterValue}
            onChange={(v) => {
              if (v === MORE) {
                setMeterEditorOpen(true)
                return
              }
              const meter = QUICK_METERS.find((m) => formatMeter(m) === v)
              if (meter) setDraft((d) => withMeter(d, meter))
            }}
            onReselect={(v) => {
              if (v === MORE) setMeterEditorOpen(true)
            }}
            options={[
              ...QUICK_METERS.map((m) => ({ value: formatMeter(m), label: formatMeter(m) })),
              { value: MORE, label: moreLabel },
            ]}
          />
        </Field>

        <Field label="Key">
          <div className={styles.row}>
            <Select<string>
              ariaLabel="Key"
              value={draft.key.tonic}
              onChange={(tonic) => {
                update({ key: { tonic, mode } })
              }}
              options={choices.map((k) => ({
                value: k.tonic,
                text: keyText(k.tonic, k.signature),
                label: (
                  <>
                    <span className={styles.tonic}>
                      <MusicText text={displayTonic(k.tonic)} />
                    </span>
                    <span className={styles.signature}>
                      <MusicText text={signatureLabel(k.signature)} />
                    </span>
                  </>
                ),
              }))}
            />
            <Segmented<Key['mode']>
              ariaLabel="Mode"
              value={mode}
              onChange={(next) => {
                // Same position in the list is the relative key.
                const tonic = KEY_CHOICES[next][keyIndex]?.tonic ?? 'C'
                update({ key: { tonic, mode: next } })
              }}
              options={[
                { value: 'major', label: 'Major' },
                { value: 'minor', label: 'Minor' },
              ]}
            />
          </div>
        </Field>

        <Field label="Tempo" htmlFor="new-arrangement-tempo">
          <div className={styles.row}>
            <span className={styles.unit} role="img" aria-label={`${noteValueName(tempo)} equals`}>
              <Glyph name={tempo.glyph} dotted={tempo.dotted} size={20} />
              <span aria-hidden="true">=</span>
            </span>
            <input
              id="new-arrangement-tempo"
              className={styles.tempo}
              inputMode="decimal"
              value={draft.tempoText}
              onChange={(e) => {
                setDraft((d) => withTempoText(d, e.target.value))
              }}
            />
          </div>
        </Field>
      </div>

      {meterEditorOpen && (
        <MeterEditor
          title="Meter"
          initial={draft.meter}
          onCancel={() => {
            setMeterEditorOpen(false)
          }}
          onApply={(meter) => {
            setDraft((d) => withMeter(d, meter))
            setMeterEditorOpen(false)
          }}
        />
      )}
    </Dialog>
  )
}

function Field({
  label,
  htmlFor,
  className,
  children,
}: {
  label: string
  htmlFor?: string
  className?: string | undefined
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      {htmlFor ? (
        <label className={styles.label} htmlFor={htmlFor}>
          {label}
        </label>
      ) : (
        <span className={styles.label}>{label}</span>
      )}
      {children}
    </div>
  )
}

function LayoutLabel({ keys, range }: { keys: string; range: string }): React.JSX.Element {
  return (
    <>
      <b>{keys}</b>
      <span className={styles.range}>{range}</span>
    </>
  )
}

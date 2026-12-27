import { useState } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { TextField } from '../../components/TextField'
import { positionAt, tickOfMeasure } from '../../model/time/meter'
import { maxScrollTick } from '../../render/viewport'
import { stopFollowing } from '../../state/follow'
import { playback } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { useUiStore } from '../../state/ui-store'
import { useViewStore } from '../../state/view-store'
import styles from './GoToMeasureDialog.module.css'

/** UI_SPEC §7.5: moves the playhead and the view to a measure. */
export function GoToMeasureDialog(): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  const [text, setText] = useState(() =>
    project
      ? String(positionAt(project.meterChanges, Math.max(0, playback.positionTick())).measure)
      : '',
  )
  if (!project) return null
  const last = positionAt(project.meterChanges, maxScrollTick(project)).measure
  const measure = /^\d+$/.test(text.trim()) ? Number(text) : 0
  const valid = measure >= 1 && measure <= last

  const close = (): void => {
    useUiStore.getState().closeDialog()
  }
  const go = (): void => {
    if (!valid) return
    const tick = tickOfMeasure(project.meterChanges, measure)
    stopFollowing()
    playback.seek(tick)
    useViewStore.getState().revealTick(tick)
    close()
  }

  return (
    <Dialog
      title="Go to measure"
      onClose={close}
      width={300}
      footer={
        <div className={styles.footer}>
          {!valid && (
            <span className={styles.range} role="status">
              Measures 1–{last}
            </span>
          )}
          <Button variant="primary" disabled={!valid} onClick={go}>
            Go
          </Button>
        </div>
      }
    >
      <TextField
        label="Measure"
        autoSelect
        inputMode="numeric"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          go()
        }}
      />
    </Dialog>
  )
}

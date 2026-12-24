import { useId } from 'react'
import { Dialog } from '../../components/Dialog'
import { useAudioStore } from '../../state/audio'
import { useSettingsStore } from '../../state/settings-store'
import { useUiStore } from '../../state/ui-store'
import styles from './SettingsDialog.module.css'

/** An on/off switch: a native checkbox, so the keyboard and screen readers know it. */
function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (on: boolean) => void
}): React.JSX.Element {
  const id = useId()
  return (
    <div className={styles.toggleRow}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className={styles.switch}
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked)
        }}
      />
    </div>
  )
}

// UI_SPEC §12. The Sound section arrives with user soundfonts in slice 7. Grid and snap
// are remembered without a control here (D21).
export function SettingsDialog(): React.JSX.Element {
  const previewNotes = useAudioStore((s) => s.previewNotes)
  const handSideBars = useSettingsStore((s) => s.handSideBars)
  return (
    <Dialog
      title="Settings"
      onClose={() => {
        useUiStore.getState().closeDialog()
      }}
      width={420}
    >
      <section className={styles.section} aria-labelledby="settings-editing">
        <h3 id="settings-editing" className={styles.heading}>
          Editing
        </h3>
        <Toggle
          label="Preview note audio"
          checked={previewNotes}
          onChange={(on) => {
            useAudioStore.setState({ previewNotes: on })
          }}
        />
      </section>
      <section className={styles.section} aria-labelledby="settings-accessibility">
        <h3 id="settings-accessibility" className={styles.heading}>
          Accessibility
        </h3>
        <Toggle
          label="Hand side bars"
          checked={handSideBars}
          onChange={(on) => {
            useSettingsStore.getState().setHandSideBars(on)
          }}
        />
      </section>
    </Dialog>
  )
}

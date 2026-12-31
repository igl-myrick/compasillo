import { Dialog } from '../../components/Dialog'
import { Toggle } from '../../components/Toggle'
import { useAudioStore } from '../../state/audio'
import { useSettingsStore } from '../../state/settings-store'
import { useUiStore } from '../../state/ui-store'
import styles from './SettingsDialog.module.css'
import { SoundSection } from './SoundSection'

// UI_SPEC §12. Grid and snap are remembered without a control here (D21).
export function SettingsDialog(): React.JSX.Element {
  const previewNotes = useAudioStore((s) => s.previewNotes)
  const handSideBars = useSettingsStore((s) => s.handSideBars)
  const showcaseAutoplay = useSettingsStore((s) => s.showcaseAutoplay)
  return (
    <Dialog
      title="Settings"
      onClose={() => {
        useUiStore.getState().closeDialog()
      }}
      width={420}
    >
      <SoundSection />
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
      <section className={styles.section} aria-labelledby="settings-showcase">
        <h3 id="settings-showcase" className={styles.heading}>
          Showcase
        </h3>
        <Toggle
          label="Auto-play when Showcase opens"
          checked={showcaseAutoplay}
          onChange={(on) => {
            useSettingsStore.getState().setShowcaseAutoplay(on)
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

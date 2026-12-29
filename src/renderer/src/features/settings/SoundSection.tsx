import { Button } from '../../components/Button'
import { useSettingsStore } from '../../state/settings-store'
import { chooseSoundfont, restoreBuiltInSoundfont, useSoundfontUiStore } from './choose-soundfont'
import settings from './SettingsDialog.module.css'
import styles from './SoundSection.module.css'

export function SoundSection(): React.JSX.Element {
  const own = useSettingsStore((s) => s.soundfont)
  const busy = useSoundfontUiStore((s) => s.busy)
  let name = 'YDP Grand Piano (built-in)'
  if (own) name = own.missing ? `${own.name} (not found)` : own.name
  return (
    <section className={settings.section} aria-labelledby="settings-sound">
      <h3 id="settings-sound" className={settings.heading}>
        Sound
      </h3>
      <div className={styles.row}>
        <span>Soundfont</span>
        <span className={styles.name} title={busy ? undefined : name} role="status">
          {busy ? 'Loading…' : name}
        </span>
      </div>
      <div className={styles.buttons}>
        <Button
          disabled={busy}
          onClick={() => {
            void chooseSoundfont()
          }}
        >
          Choose…
        </Button>
        <Button
          disabled={busy || own === null}
          onClick={() => {
            void restoreBuiltInSoundfont()
          }}
        >
          Use built-in
        </Button>
      </div>
    </section>
  )
}

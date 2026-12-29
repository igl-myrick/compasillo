import { Button } from '../../components/Button'
import { useAudioStore } from '../../state/audio'
import { useSettingsStore } from '../../state/settings-store'
import banner from '../editor/Banner.module.css'
import { chooseSoundfont, soundfontNotice, useSoundfontUiStore } from './choose-soundfont'

/** Across the top of its container, when the user's own soundfont can't be used. */
export function SoundfontNotice(): React.JSX.Element | null {
  const own = useSettingsStore((s) => s.soundfont)
  const status = useAudioStore((s) => s.status)
  const problem = useAudioStore((s) => s.soundfontProblem)
  const busy = useSoundfontUiStore((s) => s.busy)
  const dismissed = useSoundfontUiStore((s) => s.noticeDismissed)
  const text = soundfontNotice(own, status, problem)
  if (text === null || dismissed) return null
  return (
    <div className={banner.banner}>
      <span className={banner.text} role="status">
        {text}
      </span>
      <Button
        disabled={busy}
        onClick={() => {
          void chooseSoundfont()
        }}
      >
        Choose…
      </Button>
      <button
        type="button"
        className={banner.close}
        aria-label="Dismiss"
        onClick={() => {
          useSoundfontUiStore.setState({ noticeDismissed: true })
        }}
      >
        ✕
      </button>
    </div>
  )
}

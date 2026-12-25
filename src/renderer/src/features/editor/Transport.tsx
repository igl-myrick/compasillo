import { useEffect, useState } from 'react'
import { runCommand } from '../../app/app-commands'
import { Button } from '../../components/Button'
import { inForce } from '../../model/time/changes'
import { displayTempo } from '../../render/music-text'
import { canPlay, playback, usePlaybackStore } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { LabelText } from '../markers/LabelText'
import { positionParts } from './position-readout'
import styles from './Transport.module.css'

/** Often enough to read, far below the frame rate. */
const READOUT_MS = 100

/** The playhead's tick for React: on seeks, starts and stops, and in steps while playing. */
const usePositionTick = (playing: boolean): number => {
  const [tick, setTick] = useState(() => playback.positionTick())
  useEffect(() => {
    const update = (): void => {
      setTick(Math.max(0, playback.positionTick()))
    }
    const off = playback.subscribe(update)
    const timer = playing ? setInterval(update, READOUT_MS) : undefined
    return () => {
      off()
      clearInterval(timer)
    }
  }, [playing])
  return tick
}

/** Play controls, where the playhead is, and the tempo there. */
export function Transport(): React.JSX.Element | null {
  const status = usePlaybackStore((s) => s.status)
  const playable = useProjectStore((s) => canPlay(s.project))
  const meters = useProjectStore((s) => s.project?.meterChanges)
  const tempos = useProjectStore((s) => s.project?.tempoChanges)
  const tick = usePositionTick(status === 'playing')
  if (!meters || !tempos) return null
  const meter = inForce(meters, tick)
  const tempo = inForce(tempos, tick)
  const shown = meter && tempo ? displayTempo(tempo.bpm, meter) : null
  // While the soundfont loads, a click calls the start off.
  const active = status !== 'stopped'
  return (
    <div className={styles.transport}>
      <Button
        aria-label="Back to start"
        tooltip="Back to start"
        shortcut="playback.toStart"
        onClick={() => {
          runCommand('playback.toStart')
        }}
      >
        <svg className={styles.icon} viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2 2h2v10H2zM12 2v10L5 7z" />
        </svg>
      </Button>
      <Button
        aria-label={active ? 'Pause' : 'Play'}
        tooltip={active ? 'Pause' : 'Play'}
        shortcut="playback.toggle"
        disabled={!playable && !active}
        onClick={() => {
          runCommand('playback.toggle')
        }}
      >
        <svg className={styles.icon} viewBox="0 0 14 14" aria-hidden="true">
          <path d={active ? 'M3 2h3v10H3zM8 2h3v10H8z' : 'M3 2v10l9-5z'} />
        </svg>
      </Button>
      <span className={styles.position} data-testid="position">
        {positionParts(meters, tick)}
      </span>
      {shown && (
        <span className={styles.tempo}>
          <LabelText parts={[{ noteValue: shown.unit }, { text: `=${String(shown.value)}` }]} />
        </span>
      )}
    </div>
  )
}

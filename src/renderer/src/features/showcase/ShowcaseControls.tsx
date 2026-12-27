import { useEffect, useMemo, useRef } from 'react'
import { runCommand } from '../../app/app-commands'
import { Button } from '../../components/Button'
import { secondsToTick, tickToSeconds } from '../../model/time/tempo'
import type { Project } from '../../model/types'
import { showcaseTimeline } from '../../render/showcase-timeline'
import { canPlay, playback, usePlaybackStore } from '../../state/playback'
import { useUiStore } from '../../state/ui-store'
import { usePositionTick } from '../../state/use-position'
import { continueInEditor, leaveShowcase } from './open-showcase'
import styles from './ShowcaseScreen.module.css'
import { timeText } from './time-text'

/**
 * Dragging the scrubber stops the sound while the picture follows, then carries on if it
 * was playing. Arrow keys just seek.
 */
const useScrub = (endTick: number): { onPointerDown: () => void } => {
  const release = useRef<(() => void) | null>(null)
  // Leaving Showcase with the mouse still down must not start playback again.
  useEffect(
    () => () => {
      release.current?.()
    },
    [],
  )
  return {
    onPointerDown: () => {
      release.current?.()
      const resume = usePlaybackStore.getState().status !== 'stopped'
      playback.pause()
      const stopListening = (): void => {
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
        release.current = null
      }
      const onUp = (): void => {
        stopListening()
        // Let go at the very end, it stays there instead of starting over.
        if (resume && playback.positionTick() < endTick) void playback.play()
      }
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
      release.current = stopListening
    },
  }
}

/** The floating bar and the corner buttons. Hidden, they can still be reached with Tab. */
export function ShowcaseControls({
  project,
  visible,
}: {
  project: Project
  visible: boolean
}): React.JSX.Element {
  const from = useUiStore((s) => s.showcaseFrom)
  // Set until an arrangement imported straight into Showcase has been in the Editor.
  const imported = useUiStore((s) => s.importReport !== null)
  const fullScreen = useUiStore((s) => s.fullScreen)
  const status = usePlaybackStore((s) => s.status)
  // Nobody sees it move while hidden, so React stays out of the way of the drawing.
  const tick = usePositionTick(visible && status === 'playing')
  const { startTick, endTick } = useMemo(() => showcaseTimeline(project), [project])
  const scrub = useScrub(endTick)
  const tempos = project.tempoChanges
  const startSeconds = tickToSeconds(tempos, startTick)
  const total = tickToSeconds(tempos, endTick) - startSeconds
  const elapsed = Math.min(total, Math.max(0, tickToSeconds(tempos, tick) - startSeconds))
  const active = status !== 'stopped'
  return (
    <>
      <div className={styles.back}>
        <Button className={styles.floating} onClick={leaveShowcase}>
          <span aria-hidden="true">‹</span> {from === 'start' ? 'Start' : 'Editor'}
        </Button>
        {from === 'start' && imported && (
          <Button className={styles.floating} onClick={continueInEditor}>
            <span aria-hidden="true">‹</span> Editor
          </Button>
        )}
      </div>
      <Button
        className={`${styles.floating ?? ''} ${styles.fullScreen ?? ''}`}
        tooltip={fullScreen ? 'Exit full screen' : 'Full screen'}
        shortcut="view.fullScreen"
        onClick={() => {
          window.api.setFullScreen(!fullScreen)
        }}
      >
        {fullScreen ? 'Exit full screen' : 'Full screen'}
      </Button>
      <div className={`${styles.floating ?? ''} ${styles.bar ?? ''}`}>
        <Button
          aria-label="Restart"
          tooltip="Restart"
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
          variant="primary"
          aria-label={active ? 'Pause' : 'Play'}
          tooltip={active ? 'Pause' : 'Play'}
          shortcut="playback.toggle"
          disabled={!canPlay(project) && !active}
          onClick={() => {
            runCommand('playback.toggle')
          }}
        >
          <svg className={styles.icon} viewBox="0 0 14 14" aria-hidden="true">
            <path d={active ? 'M3 2h3v10H3zM8 2h3v10H8z' : 'M3 2v10l9-5z'} />
          </svg>
        </Button>
        <span className={styles.time}>{timeText(elapsed)}</span>
        <input
          type="range"
          className={styles.scrubber}
          style={
            {
              '--played': `${String(total > 0 ? (elapsed / total) * 100 : 0)}%`,
            } as React.CSSProperties
          }
          aria-label="Position"
          aria-valuetext={timeText(elapsed)}
          min={0}
          max={total}
          step="any"
          value={elapsed}
          onPointerDown={scrub.onPointerDown}
          onChange={(e) => {
            const seconds = Number(e.target.value)
            playback.seek(
              seconds >= total ? endTick : secondsToTick(tempos, startSeconds + seconds),
            )
          }}
        />
        <span className={styles.time}>{timeText(total)}</span>
      </div>
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import { reachedByKeyboard } from '../../app/keyboard-focus'
import { playback, usePlaybackStore } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { commandsBlocked, useUiStore } from '../../state/ui-store'
import { createControlsVisibility, type ControlsVisibility } from './controls-visibility'
import { leaveShowcase } from './open-showcase'
import { ShowcaseCanvas } from './ShowcaseCanvas'
import { ShowcaseControls } from './ShowcaseControls'
import styles from './ShowcaseScreen.module.css'

/** Keeps main informed, for the menu bar and the display's sleep. */
const useReportToMain = (): void => {
  useEffect(() => {
    const report = (): void => {
      window.api.setShowcase({
        active: true,
        playing: usePlaybackStore.getState().status === 'playing',
      })
    }
    report()
    const off = usePlaybackStore.subscribe(report)
    return () => {
      off()
      window.api.setShowcase({ active: false, playing: false })
    }
  }, [])
}

/** Esc leaves full screen first, then Showcase. */
const useEscape = (): void => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.repeat) return
      const ui = useUiStore.getState()
      // A dialog's own.
      if (commandsBlocked(ui)) return
      e.preventDefault()
      if (ui.fullScreen) window.api.setFullScreen(false)
      else leaveShowcase()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
}

export function ShowcaseScreen(): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  const screenRef = useRef<HTMLElement>(null)
  const controlsRef = useRef<ControlsVisibility | null>(null)
  const [visible, setVisible] = useState(true)
  useReportToMain()
  useEscape()

  useEffect(() => {
    const controls = createControlsVisibility({
      setTimer: (cb, ms) => {
        const timer = setTimeout(cb, ms)
        return () => {
          clearTimeout(timer)
        }
      },
      onChange: setVisible,
    })
    controlsRef.current = controls
    const onStatus = (): void => {
      if (usePlaybackStore.getState().status === 'playing') controls.playbackStarted()
      else if (usePlaybackStore.getState().status === 'stopped') controls.playbackStopped()
    }
    if (usePlaybackStore.getState().status === 'playing') controls.playbackStarted()
    const offStatus = usePlaybackStore.subscribe((s, prev) => {
      if (s.status !== prev.status) onStatus()
    })
    // For e2e tests, which can't see inside the canvas. Only a few times a second while
    // playing, so it costs the drawing nothing.
    const syncAttributes = (): void => {
      const screen = screenRef.current
      if (!screen) return
      screen.dataset['position'] = String(playback.positionTick())
      screen.dataset['playing'] = String(usePlaybackStore.getState().status === 'playing')
    }
    syncAttributes()
    const offPlayback = playback.subscribe(syncAttributes)
    const whilePlaying = setInterval(() => {
      if (usePlaybackStore.getState().status === 'playing') syncAttributes()
    }, 250)
    return () => {
      offStatus()
      offPlayback()
      clearInterval(whilePlaying)
      controls.dispose()
      controlsRef.current = null
      setVisible(true)
    }
  }, [])

  // Chromium also sends a move when something changes under a still pointer.
  const lastMove = useRef({ x: NaN, y: NaN })
  if (!project) return null
  return (
    <main
      ref={screenRef}
      className={styles.screen}
      data-testid="showcase"
      data-background={project.showcase.background}
      data-controls={visible ? 'shown' : 'hidden'}
      onPointerMove={(e) => {
        const { x, y } = lastMove.current
        if (e.screenX === x && e.screenY === y) return
        lastMove.current = { x: e.screenX, y: e.screenY }
        controlsRef.current?.moved()
      }}
      onFocus={(e) => {
        // A mouse click focuses a button too; only the keyboard keeps the controls up.
        controlsRef.current?.focusChanged(reachedByKeyboard(e.target))
      }}
      onBlur={() => {
        controlsRef.current?.focusChanged(false)
      }}
    >
      <ShowcaseCanvas />
      <ShowcaseControls project={project} visible={visible} />
    </main>
  )
}

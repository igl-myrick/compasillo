// The Showcase picture. Like the Editor's canvas, React mounts it once and the draw
// loop reads the playback clock from then on.
import { useEffect, useRef } from 'react'
import { LAYOUT_RANGES } from '@shared/constants'
import type { Project } from '../../model/types'
import { createCanvasSurface, type CanvasSurface } from '../../render/canvas-surface'
import { showcaseTimeline, type ShowcaseTimeline } from '../../render/showcase-timeline'
import { layoutCanvas } from '../../render/viewport'
import { playback, usePlaybackStore } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { useThemeStore } from '../../state/theme-store'
import styles from './ShowcaseScreen.module.css'

export function ShowcaseCanvas(): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    // Null only while the surface draws its first frame.
    let surface: CanvasSurface | null = null
    let size = { width: 0, height: 0 }
    // Worked out from every note, so once per project rather than once per frame.
    let known: { project: Project; timeline: ShowcaseTimeline } | null = null
    const timelineOf = (project: Project): ShowcaseTimeline => {
      if (known?.project !== project) known = { project, timeline: showcaseTimeline(project) }
      return known.timeline
    }

    surface = createCanvasSurface(canvas, {
      draw: (renderer, frameTime) => {
        const { project } = useProjectStore.getState()
        if (!project || size.width === 0 || size.height === 0) return
        renderer.drawShowcase({
          project,
          layout: layoutCanvas('falling', size, LAYOUT_RANGES[project.layout]),
          theme: useThemeStore.getState().theme,
          tick: playback.positionTick(frameTime),
          timeline: timelineOf(project),
        })
      },
      onResize: (next) => {
        size = next
      },
    })
    const { invalidate, setContinuous, dispose } = surface
    const drawWhilePlaying = (): void => {
      setContinuous(usePlaybackStore.getState().status === 'playing')
    }
    const offs = [
      useProjectStore.subscribe(invalidate),
      useThemeStore.subscribe(invalidate),
      playback.subscribe(invalidate),
      usePlaybackStore.subscribe(drawWhilePlaying),
    ]
    drawWhilePlaying()
    // A canvas doesn't wait for a font: text drawn before it loads stays in the fallback.
    let mounted = true
    void document.fonts.load('700 16px Manrope').then(() => {
      if (mounted) invalidate()
    })
    return () => {
      mounted = false
      for (const off of offs) off()
      dispose()
    }
  }, [])

  return <canvas ref={canvasRef} className={styles.canvas} />
}

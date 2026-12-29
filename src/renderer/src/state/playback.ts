// Playing the arrangement: one playhead, shared by every screen. The position is read
// each frame through positionTick and never put in a store; the store holds only
// whether it's playing.
import { create } from 'zustand'
import type { AudioEngine, PlaybackSource } from '../audio/engine'
import { lastNoteEnd } from '../model/last-note-end'
import type { Project } from '../model/types'
import { onEngineSwitch, playbackEngine } from './audio'
import { useProjectStore } from './project-store'
import { useSelectionStore } from './selection-store'

export type PlaybackStatus = 'stopped' | 'starting' | 'playing'
export type PlaybackRange = { startTick: number; endTick: number }

/** Written only by the controller below. */
export const usePlaybackStore = create<{ status: PlaybackStatus }>()(() => ({ status: 'stopped' }))

export const canPlay = (project: Project | null): boolean =>
  project !== null && lastNoteEnd(project) > 0

// Function properties, not methods, so they can be passed around unbound.
export interface PlaybackController {
  /** Loads the soundfont first if needed. Starts over when the playhead is at the end. */
  play: () => Promise<void>
  pause: () => void
  toggle: () => void
  /** Keeps playing from there if it was playing. */
  seek: (tick: number) => void
  toStart: () => void
  /** Fractional. Pass the animation frame's time when drawing. */
  positionTick: (frameTimeMs?: number) => number
  /** Seeks, starts and stops; not every frame. Returns a function that stops listening. */
  subscribe: (cb: () => void) => () => void
  /** Another screen's own range; null goes back to the Editor's, 0 to the last note's end. */
  setRange: (getRange: ((project: Project) => PlaybackRange) | null) => void
  /** Stops and goes back to tick 0, for another arrangement or none. */
  reset: () => void
  dispose: () => void
}

const editorRange = (project: Project): PlaybackRange => ({
  startTick: 0,
  endTick: lastNoteEnd(project),
})

export const createPlaybackController = (deps: {
  playbackEngine: () => Promise<AudioEngine>
  onEngineSwitch?: (cb: () => void) => () => void
}): PlaybackController => {
  let engine: AudioEngine | null = null
  let offEnded: (() => void) | null = null
  /** Where the playhead stands while nothing plays. */
  let restTick = 0
  let rangeOf = editorRange
  /** Changes whenever a start still waiting for the soundfont must not go ahead. */
  let attempt = 0
  const listeners = new Set<() => void>()

  const status = (): PlaybackStatus => usePlaybackStore.getState().status
  const settle = (next: PlaybackStatus): void => {
    usePlaybackStore.setState({ status: next })
    for (const cb of [...listeners]) cb()
  }

  const currentRange = (): PlaybackRange => {
    const { project } = useProjectStore.getState()
    return project ? rangeOf(project) : { startTick: 0, endTick: 0 }
  }
  const sourceOf = (project: Project): PlaybackSource => ({
    notes: project.tracks.flatMap((t) => t.notes.map((n) => ({ ...n, trackId: t.id }))),
    tempos: project.tempoChanges,
    endTick: rangeOf(project).endTick,
  })

  const stopAt = (tick: number): void => {
    attempt++
    engine?.pause()
    restTick = tick
    settle('stopped')
  }

  const use = (next: AudioEngine): void => {
    if (engine === next) return
    offEnded?.()
    engine = next
    offEnded = next.onEnded(() => {
      stopAt(next.positionTick())
    })
  }

  const positionTick = (frameTimeMs?: number): number =>
    engine && status() === 'playing' ? engine.positionTick(frameTimeMs) : restTick

  const play = async (): Promise<void> => {
    if (status() !== 'stopped' || !canPlay(useProjectStore.getState().project)) return
    useSelectionStore.getState().moveToPlayhead()
    const mine = ++attempt
    settle('starting')
    const next = await deps.playbackEngine()
    const { project } = useProjectStore.getState()
    if (mine !== attempt || !project) return
    use(next)
    const { startTick, endTick } = rangeOf(project)
    const from = restTick >= endTick ? startTick : Math.max(startTick, restTick)
    next.setSource(sourceOf(project))
    next.play(from)
    settle('playing')
  }

  const pause = (): void => {
    if (status() !== 'stopped') stopAt(positionTick())
  }

  const seek = (tick: number): void => {
    useSelectionStore.getState().moveToPlayhead()
    const { startTick, endTick } = currentRange()
    const to = Math.max(startTick, tick)
    if (status() === 'playing' && to >= endTick) {
      stopAt(to)
      return
    }
    restTick = to
    if (status() === 'playing') engine?.seek(to)
    settle(status())
  }

  // The old engine is about to be released.
  const offSwitch = deps.onEngineSwitch?.(() => {
    pause()
    offEnded?.()
    offEnded = null
    engine = null
  })

  const offProject = useProjectStore.subscribe((s, prev) => {
    if (s.project === prev.project || status() !== 'playing') return
    if (s.project) engine?.setSource(sourceOf(s.project))
    else stopAt(0)
  })

  return {
    play,
    pause,
    toggle: () => {
      if (status() === 'stopped') void play()
      else pause()
    },
    seek,
    toStart: () => {
      seek(currentRange().startTick)
    },
    positionTick,
    subscribe: (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    setRange: (getRange) => {
      rangeOf = getRange ?? editorRange
      const { project } = useProjectStore.getState()
      if (project && status() === 'playing') engine?.setSource(sourceOf(project))
    },
    reset: () => {
      stopAt(0)
    },
    dispose: () => {
      stopAt(0)
      offEnded?.()
      offProject()
      offSwitch?.()
      listeners.clear()
    },
  }
}

export const playback = createPlaybackController({ playbackEngine, onEngineSwitch })

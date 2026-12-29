import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AudioEngine } from '../audio/engine'
import { createFakeEngine, type FakeEngine } from '../audio/fake-engine'
import { addNotes, deleteNotes } from '../model/commands/notes'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import { startArrangement } from './document-store'
import { performEdit } from './editing'
import { canPlay, createPlaybackController, playback, usePlaybackStore } from './playback'
import type { PlaybackController } from './playback'
import { useProjectStore } from './project-store'
import { useSelectionStore } from './selection-store'

const placeNote = (startTick: number, pitch = 60): string => {
  const trackId = useProjectStore.getState().project?.tracks[0]?.id ?? ''
  const result = performEdit(addNotes, {
    trackId,
    notes: [{ pitch, startTick, durationTicks: 480, velocity: 80, hand: null }],
  })
  if (!result.ok) throw new Error('place failed')
  return result.createdIds[0] ?? ''
}
const status = (): string => usePlaybackStore.getState().status

let engine: FakeEngine
let player: PlaybackController

beforeEach(() => {
  useProjectStore.getState().openProject(createProject({}, sequentialIds('p')))
  engine = createFakeEngine()
  player = createPlaybackController({ playbackEngine: () => Promise.resolve(engine) })
})
afterEach(() => {
  player.dispose()
  useProjectStore.getState().closeProject()
})

describe('playback', () => {
  it('has a position before any engine has loaded', () => {
    player.seek(960)
    expect(player.positionTick()).toBe(960)
    expect(status()).toBe('stopped')
  })

  it('plays from the playhead, and pausing keeps the place', async () => {
    placeNote(0)
    placeNote(960, 62)
    player.seek(480)
    await player.play()
    expect(status()).toBe('playing')
    engine.time.advance(0.27)
    player.pause()
    expect(status()).toBe('stopped')
    const at = player.positionTick()
    expect(at).toBeCloseTo(720, -1)
    engine.time.advance(1)
    expect(player.positionTick()).toBe(at)
  })

  it('stops where it is when the sound is switched, and plays on with the new one', async () => {
    const next = createFakeEngine()
    let current = engine
    let switching = (): void => undefined
    const own = createPlaybackController({
      playbackEngine: () => Promise.resolve(current),
      onEngineSwitch: (cb) => {
        switching = cb
        return () => undefined
      },
    })
    placeNote(0)
    placeNote(960, 62)
    await own.play()
    engine.time.advance(0.52)
    switching()
    current = next
    expect(status()).toBe('stopped')
    expect(own.positionTick()).toBeCloseTo(480, -1)
    await own.play()
    next.time.advance(1)
    expect(next.played).toContain(62)
    expect(engine.played).not.toContain(62)
    own.dispose()
  })

  it('plays from the start when the playhead is at or past the end', async () => {
    placeNote(0)
    player.seek(480)
    await player.play()
    expect(player.positionTick()).toBe(0)
  })

  it('stops at the last note’s end', async () => {
    placeNote(0)
    await player.play()
    engine.time.advance(1)
    expect(status()).toBe('stopped')
    expect(player.positionTick()).toBe(480)
  })

  it('can’t play without notes', async () => {
    expect(canPlay(useProjectStore.getState().project)).toBe(false)
    await player.play()
    expect(status()).toBe('stopped')
    placeNote(0)
    expect(canPlay(useProjectStore.getState().project)).toBe(true)
  })

  it('playing and seeking forget the insertion point', async () => {
    placeNote(0)
    const spot = { tick: 480, pitch: 60 }
    useSelectionStore.getState().setInsertion(spot)
    await player.play()
    expect(useSelectionStore.getState().insertion).toBeNull()
    useSelectionStore.getState().setInsertion(spot)
    player.seek(100)
    expect(useSelectionStore.getState().insertion).toBeNull()
  })

  it('an edit while playing reaches the engine', async () => {
    placeNote(0)
    placeNote(960)
    await player.play()
    const id = placeNote(1920, 72)
    expect(engine.sources.at(-1)?.notes).toHaveLength(3)
    expect(engine.sources.at(-1)?.endTick).toBe(2400)
    performEdit(deleteNotes, { noteIds: [id] })
    expect(engine.sources.at(-1)?.endTick).toBe(1440)
  })

  it('seeking past the end while playing stops there', async () => {
    placeNote(0)
    await player.play()
    player.seek(9600)
    expect(status()).toBe('stopped')
    expect(player.positionTick()).toBe(9600)
  })

  it('uses another range when given one', async () => {
    placeNote(0)
    player.setRange(() => ({ startTick: -960, endTick: 4800 }))
    player.toStart()
    expect(player.positionTick()).toBe(-960)
    await player.play()
    engine.time.advance(2.5)
    expect(status()).toBe('playing')
    player.pause()
    player.setRange(null)
    player.toStart()
    expect(player.positionTick()).toBe(0)
  })

  it('tells listeners about seeks, starts and stops', async () => {
    placeNote(0)
    const changed = vi.fn()
    player.subscribe(changed)
    player.seek(100)
    expect(changed).toHaveBeenCalledTimes(1)
    await player.play()
    changed.mockClear()
    engine.time.advance(1)
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('opening another arrangement goes back to the start', () => {
    playback.seek(960)
    startArrangement(createProject({}, sequentialIds('q')))
    expect(playback.positionTick()).toBe(0)
  })
})

// Review Focus 2.
describe('while the soundfont loads', () => {
  let loaded: (engine: AudioEngine) => void

  beforeEach(() => {
    player.dispose()
    player = createPlaybackController({
      playbackEngine: () =>
        new Promise((resolve) => {
          loaded = resolve
        }),
    })
    placeNote(0)
  })

  it('leaving the arrangement means it never plays', async () => {
    const starting = player.play()
    expect(status()).toBe('starting')
    player.reset()
    loaded(engine)
    await starting
    expect(engine.playing).toBe(false)
    expect(status()).toBe('stopped')
  })

  it('pressing Play again cancels', async () => {
    const starting = player.play()
    player.toggle()
    expect(status()).toBe('stopped')
    loaded(engine)
    await starting
    expect(engine.playing).toBe(false)
  })
})

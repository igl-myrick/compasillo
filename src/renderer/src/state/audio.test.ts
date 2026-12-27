import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { createFakeEngine } from '../audio/fake-engine'
import type { AudioEngine } from '../audio/engine'
import { addNotes } from '../model/commands/notes'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import { createAudioController, useAudioStore, type AudioDeps } from './audio'
import { createKeyboardInput } from '../features/editor/keyboard-input'
import { performEdit } from './editing'
import { useProjectStore } from './project-store'

const soundfont = (): ReturnType<AudioDeps['readSoundfont']> =>
  Promise.resolve({ ok: true, bytes: new ArrayBuffer(8), name: 'piano.sf3' })

const placeNote = (pitch: number): string => {
  const trackId = useProjectStore.getState().project?.tracks[0]?.id ?? ''
  const result = performEdit(addNotes, {
    trackId,
    notes: [{ pitch, startTick: 0, durationTicks: 480, velocity: 80, hand: null }],
  })
  if (!result.ok) throw new Error('place failed')
  return result.createdIds[0] ?? ''
}

let errors: MockInstance<typeof console.error>

beforeEach(() => {
  useAudioStore.setState({ status: 'idle', previewNotes: true, keyRange: null })
  useProjectStore.getState().openProject(createProject({}, sequentialIds('p')))
  errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  errors.mockRestore()
})

describe('startAudio', () => {
  it('loads once and reports ready with the key range', async () => {
    const engine = createFakeEngine()
    const createEngine = vi.fn(() => Promise.resolve<AudioEngine>(engine))
    const audio = createAudioController({ createEngine, readSoundfont: soundfont })
    const first = audio.startAudio()
    expect(useAudioStore.getState().status).toBe('loading')
    await Promise.all([first, audio.startAudio()])
    expect(createEngine).toHaveBeenCalledTimes(1)
    expect(useAudioStore.getState()).toMatchObject({
      status: 'ready',
      keyRange: { low: 21, high: 108 },
    })
  })

  it('a missing built-in file means missing status and silent auditions', async () => {
    const createEngine = vi.fn(() => Promise.resolve<AudioEngine>(createFakeEngine()))
    const audio = createAudioController({
      createEngine,
      readSoundfont: () => Promise.resolve({ ok: false, reason: 'missing' }),
    })
    await audio.startAudio()
    expect(useAudioStore.getState().status).toBe('missing')
    expect(createEngine).not.toHaveBeenCalled()
    expect(errors).toHaveBeenCalledTimes(1)
    expect(() => {
      audio.audition([placeNote(60)])
    }).not.toThrow()
  })

  it('a failing load is contained, reported once and releases the engine', async () => {
    const engine = createFakeEngine()
    engine.loadSoundfont = () => Promise.reject(new Error('bad file'))
    const dispose = vi.fn()
    engine.dispose = dispose
    const audio = createAudioController({
      createEngine: () => Promise.resolve(engine),
      readSoundfont: soundfont,
    })
    await expect(audio.startAudio()).resolves.toBeUndefined()
    expect(useAudioStore.getState().status).toBe('failed')
    expect(errors).toHaveBeenCalledTimes(1)
    expect(dispose).toHaveBeenCalledTimes(1)
  })
})

describe('audition', () => {
  it('plays the given notes only when ready and Preview Note Audio is on', async () => {
    const engine = createFakeEngine()
    const audio = createAudioController({
      createEngine: () => Promise.resolve(engine),
      readSoundfont: soundfont,
    })
    const id = placeNote(64)
    audio.audition([id])
    expect(engine.events).toEqual([])
    await audio.startAudio()
    audio.audition([id])
    expect(engine.events).toEqual([['on', 64, 80]])
    useAudioStore.getState().togglePreview()
    audio.audition([id])
    expect(engine.events).toHaveLength(1)
  })

  it('never throws when the engine does, and logs once', async () => {
    const engine = createFakeEngine()
    engine.noteOn = () => {
      throw new Error('synth gone')
    }
    const audio = createAudioController({
      createEngine: () => Promise.resolve(engine),
      readSoundfont: soundfont,
    })
    await audio.startAudio()
    const id = placeNote(60)
    expect(() => {
      audio.audition([id])
      audio.audition([id])
    }).not.toThrow()
    expect(errors).toHaveBeenCalledTimes(1)
  })
})

describe('playInput', () => {
  const setup = () => {
    const engine = createFakeEngine()
    const audio = createAudioController({
      createEngine: () => Promise.resolve(engine),
      readSoundfont: soundfont,
    })
    const keys = createKeyboardInput()
    const stop = audio.playInput(keys)
    return { engine, audio, keys, stop }
  }

  it('sounds a key until it is let go, also with Preview Note Audio off', async () => {
    const { engine, audio, keys } = setup()
    await audio.startAudio()
    useAudioStore.getState().togglePreview()
    keys.hold(64)
    expect(engine.events).toEqual([['on', 64, 80]])
    keys.hold(null)
    expect(engine.events).toEqual([
      ['on', 64, 80],
      ['off', 64],
    ])
  })

  it('sounds over the music', async () => {
    const { engine, audio, keys } = setup()
    const playing = await audio.playbackEngine()
    playing.setSource({ notes: [], tempos: [{ tick: 0, bpm: 120 }], endTick: 9600 })
    playing.play(0)
    keys.hold(64)
    expect(engine.events).toEqual([['on', 64, 80]])
    expect(playing.playing).toBe(true)
    playing.pause()
  })

  it('starts a key pressed while the piano was loading, if it is still held', async () => {
    const { engine, audio, keys } = setup()
    keys.hold(60)
    keys.hold(64)
    expect(engine.events).toEqual([])
    await audio.startAudio()
    await vi.waitFor(() => {
      expect(engine.events).toEqual([['on', 64, 80]])
    })
  })

  it('strikes a key pressed twice while the piano was loading only once', async () => {
    const { engine, audio, keys } = setup()
    keys.hold(60)
    keys.hold(null)
    keys.hold(60)
    await audio.startAudio()
    await vi.waitFor(() => {
      expect(engine.events.length).toBeGreaterThan(0)
    })
    await Promise.resolve()
    expect(engine.events).toEqual([['on', 60, 80]])
  })

  it('a preview that ends doesn’t cut a held key short', async () => {
    vi.useFakeTimers()
    try {
      const { engine, audio, keys } = setup()
      await audio.startAudio()
      audio.audition([placeNote(60)])
      keys.hold(60)
      vi.advanceTimersByTime(2000)
      expect(engine.events).toEqual([
        ['on', 60, 80],
        ['off', 60],
        ['on', 60, 80],
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  it('lets go of a held key when the input goes away', async () => {
    const { engine, audio, keys, stop } = setup()
    await audio.startAudio()
    keys.hold(64)
    stop()
    expect(engine.events.at(-1)).toEqual(['off', 64])
  })
})

describe('useAudioStore', () => {
  it('previews notes by default and toggles', () => {
    expect(useAudioStore.getState().previewNotes).toBe(true)
    useAudioStore.getState().togglePreview()
    expect(useAudioStore.getState().previewNotes).toBe(false)
  })
})

describe('playbackEngine', () => {
  it('still runs the position when the soundfont is missing', async () => {
    const audio = createAudioController({
      createEngine: () => Promise.resolve<AudioEngine>(createFakeEngine()),
      readSoundfont: () => Promise.resolve({ ok: false, reason: 'missing' }),
    })
    const engine = await audio.playbackEngine()
    engine.setSource({ notes: [], tempos: [{ tick: 0, bpm: 120 }], endTick: 9600 })
    engine.play(0)
    await vi.waitFor(() => {
      expect(engine.positionTick()).toBeGreaterThan(20)
    })
    engine.pause()
  })

  it('gives the loaded engine, and notes are not previewed while it plays', async () => {
    const engine = createFakeEngine()
    const audio = createAudioController({
      createEngine: () => Promise.resolve(engine),
      readSoundfont: soundfont,
    })
    const id = placeNote(60)
    const playing = await audio.playbackEngine()
    playing.setSource({ notes: [], tempos: [{ tick: 0, bpm: 120 }], endTick: 9600 })
    playing.play(0)
    audio.audition([id])
    expect(engine.events).toEqual([])
    playing.pause()
    audio.audition([id])
    expect(engine.events).toEqual([['on', 60, 80]])
  })
})

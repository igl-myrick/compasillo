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
  Promise.resolve({
    ok: true,
    bytes: new ArrayBuffer(8),
    name: 'piano.sf3',
    builtIn: true,
    fellBack: null,
  })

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
  useAudioStore.setState({
    status: 'idle',
    previewNotes: true,
    keyRange: null,
    soundfontProblem: null,
  })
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

/** An engine that says whether it was released, and loads as told. */
const engineThat = (load: AudioEngine['loadSoundfont']) => {
  const released = vi.fn()
  return Object.assign(createFakeEngine(), { loadSoundfont: load, dispose: released, released })
}
const range = (low: number, high: number) => ({ name: 'x', keyRange: { low, high } })
const loads = (low = 21, high = 108) => engineThat(() => Promise.resolve(range(low, high)))
const refuses = () => engineThat(() => Promise.reject(new Error('bad file')))
/** Hands out the given engines in order. */
const engines = (...list: AudioEngine[]) => {
  const left = [...list]
  return () => {
    const next = left.shift()
    return next ? Promise.resolve(next) : Promise.reject(new Error('No engine left'))
  }
}

describe("the user's own soundfont", () => {
  it('says when it was replaced by the built-in one', async () => {
    const audio = createAudioController({
      createEngine: engines(loads()),
      readSoundfont: async () => ({ ...(await soundfont()), fellBack: 'missing' as const }),
    })
    await audio.startAudio()
    expect(useAudioStore.getState()).toMatchObject({ status: 'ready', soundfontProblem: 'missing' })
  })

  it('gives way to the built-in one when it cannot be loaded', async () => {
    const bad = refuses()
    const readSoundfont = vi.fn(async (builtIn: boolean) => ({ ...(await soundfont()), builtIn }))
    const audio = createAudioController({ createEngine: engines(bad, loads()), readSoundfont })
    await audio.startAudio()
    expect(readSoundfont.mock.calls).toEqual([[false], [true]])
    expect(bad.released).toHaveBeenCalledTimes(1)
    expect(useAudioStore.getState()).toMatchObject({
      status: 'ready',
      soundfontProblem: 'unreadable',
    })
  })

  it('gives way when loading it never ends', async () => {
    vi.useFakeTimers()
    try {
      const stuck = engineThat(() => new Promise(() => undefined))
      const audio = createAudioController({
        createEngine: engines(stuck, loads()),
        readSoundfont: async (builtIn) => ({ ...(await soundfont()), builtIn }),
      })
      const started = audio.startAudio()
      await vi.advanceTimersByTimeAsync(60_000)
      await started
      expect(stuck.released).toHaveBeenCalledTimes(1)
      expect(useAudioStore.getState().status).toBe('ready')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('switchSoundfont', () => {
  const bytes = new ArrayBuffer(8)

  it('swaps in the new sound, telling playback first', async () => {
    const [old, next] = [loads(), loads(30, 90)]
    const audio = createAudioController({
      createEngine: engines(old, next),
      readSoundfont: async () => ({ ...(await soundfont()), fellBack: 'missing' as const }),
    })
    await audio.startAudio()
    const told = vi.fn(() => {
      expect(old.released).not.toHaveBeenCalled()
    })
    audio.onEngineSwitch(told)
    expect(await audio.switchSoundfont(bytes)).toBe(true)
    expect(told).toHaveBeenCalledTimes(1)
    expect(old.released).toHaveBeenCalledTimes(1)
    expect(useAudioStore.getState()).toMatchObject({
      status: 'ready',
      keyRange: { low: 30, high: 90 },
      soundfontProblem: null,
    })
    audio.audition([placeNote(60)])
    expect(old.events).toEqual([])
    expect(next.events).toEqual([['on', 60, 80]])
  })

  it('keeps the old sound when the new one cannot be used', async () => {
    const [old, bad] = [loads(), refuses()]
    const audio = createAudioController({
      createEngine: engines(old, bad),
      readSoundfont: soundfont,
    })
    await audio.startAudio()
    const told = vi.fn()
    audio.onEngineSwitch(told)
    expect(await audio.switchSoundfont(bytes)).toBe(false)
    expect(told).not.toHaveBeenCalled()
    expect(old.released).not.toHaveBeenCalled()
    expect(bad.released).toHaveBeenCalledTimes(1)
    audio.audition([placeNote(60)])
    expect(old.events).toEqual([['on', 60, 80]])
  })

  it('the last one chosen wins', async () => {
    let finishFirst = (): void => undefined
    const first = engineThat(
      () =>
        new Promise((resolve) => {
          finishFirst = () => {
            resolve(range(1, 2))
          }
        }),
    )
    const second = loads(30, 90)
    const audio = createAudioController({
      createEngine: engines(first, second),
      readSoundfont: soundfont,
    })
    const one = audio.switchSoundfont(bytes)
    const two = audio.switchSoundfont(bytes)
    expect(await two).toBe(true)
    finishFirst()
    expect(await one).toBe(false)
    expect(first.released).toHaveBeenCalledTimes(1)
    expect(second.released).not.toHaveBeenCalled()
    expect(useAudioStore.getState().keyRange).toEqual({ low: 30, high: 90 })
  })

  it('works before any sound was loaded, and nothing loads afterwards', async () => {
    const readSoundfont = vi.fn(soundfont)
    const audio = createAudioController({ createEngine: engines(loads(30, 90)), readSoundfont })
    expect(await audio.switchSoundfont(bytes)).toBe(true)
    await audio.startAudio()
    expect(readSoundfont).not.toHaveBeenCalled()
    expect(useAudioStore.getState().status).toBe('ready')
  })

  it('replaces a sound that was still loading when it was chosen', async () => {
    let finishOld = (): void => undefined
    const old = engineThat(
      () =>
        new Promise((resolve) => {
          finishOld = () => {
            resolve(range(1, 2))
          }
        }),
    )
    const next = loads(30, 90)
    const createEngine = vi.fn(engines(old, next))
    const audio = createAudioController({ createEngine, readSoundfont: soundfont })
    const started = audio.startAudio()
    await vi.waitFor(() => {
      expect(createEngine).toHaveBeenCalledTimes(1)
    })
    const switched = audio.switchSoundfont(bytes)
    finishOld()
    await started
    expect(await switched).toBe(true)
    expect(old.released).toHaveBeenCalledTimes(1)
    expect(useAudioStore.getState().keyRange).toEqual({ low: 30, high: 90 })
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

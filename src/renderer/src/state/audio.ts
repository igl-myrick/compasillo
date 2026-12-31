// Audio for the Editor: loading the soundfont (the user's own or the built-in one),
// switching to another, and auditioning notes. Sound is a nicety here, so nothing in this file may block or
// break editing: every engine error is caught, logged once and then ignored.
import { create } from 'zustand'
import { createAuditioner } from '../audio/audition'
import type { AudioEngine, SoundfontInfo } from '../audio/engine'
import type { NoteInput } from '../audio/note-input'
import { createSilentEngine } from '../audio/silent-engine'
import { useProjectStore } from './project-store'
import { soundfontReceiver, type ReceivedSoundfont } from './receive-soundfont'

export type AudioStatus = 'idle' | 'loading' | 'ready' | 'missing' | 'failed'

interface AudioStore {
  status: AudioStatus
  /** Auditioning on place and select (UI_SPEC §12: on by default, for the session). */
  previewNotes: boolean
  keyRange: SoundfontInfo['keyRange'] | null
  /** Why the built-in soundfont plays instead of the user's own. */
  soundfontProblem: 'missing' | 'unreadable' | null
  togglePreview(): void
}

export const useAudioStore = create<AudioStore>()((set) => ({
  status: 'idle',
  previewNotes: true,
  keyRange: null,
  soundfontProblem: null,
  togglePreview: () => {
    set((s) => ({ previewNotes: !s.previewNotes }))
  },
}))

export type AudioDeps = {
  createEngine(): Promise<AudioEngine>
  readSoundfont(builtIn: boolean): Promise<ReceivedSoundfont>
}

/** A damaged file could keep the synth busy forever. The largest take a few seconds. */
const LOAD_LIMIT_MS = 60_000

const withinLimit = <T>(work: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('The soundfont took too long to load.'))
    }, LOAD_LIMIT_MS)
    work.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/** Wraps every engine call so a failing synth can't throw into editing code or timers. */
const contained = (engine: AudioEngine, report: (error: unknown) => void): AudioEngine => {
  const guard =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A): void => {
      try {
        fn(...args)
      } catch (error) {
        report(error)
      }
    }
  return {
    get ready() {
      return engine.ready
    },
    loadSoundfont: (bytes) => engine.loadSoundfont(bytes),
    noteOn: guard((pitch: number, velocity: number) => {
      engine.noteOn(pitch, velocity)
    }),
    noteOff: guard((pitch: number) => {
      engine.noteOff(pitch)
    }),
    allNotesOff: guard(() => {
      engine.allNotesOff()
    }),
    dispose: guard(() => {
      engine.dispose()
    }),
    get playing() {
      return engine.playing
    },
    setSource: guard(engine.setSource),
    play: guard(engine.play),
    pause: guard(engine.pause),
    seek: guard(engine.seek),
    setMuted: guard(engine.setMuted),
    holdAt: guard(engine.holdAt),
    positionTick: engine.positionTick,
    onEnded: engine.onEnded,
  }
}

export type AudioController = {
  startAudio: () => Promise<void>
  /** The loaded engine, or a silent one if there's no sound to be had. */
  playbackEngine: () => Promise<AudioEngine>
  /** Loads into a new engine and swaps only on success. Resolves false if the file can't be used. */
  switchSoundfont: (bytes: ArrayBuffer) => Promise<boolean>
  /** Called while the old engine still works. Returns a function that stops listening. */
  onEngineSwitch: (cb: () => void) => () => void
  audition: (ids: readonly string[]) => void
  /**
   * Sounds the notes played on an input, whatever Preview Note Audio says and also over
   * the music. Returns a function that disconnects it and lets go of what it holds.
   */
  playInput: (input: NoteInput) => () => void
}

export const createAudioController = (deps: AudioDeps): AudioController => {
  let loaded: AudioEngine | null = null
  let silent: AudioEngine | null = null
  let started: Promise<void> | null = null
  let auditioner: ReturnType<typeof createAuditioner> | null = null
  let reported = false
  let switches = 0
  const switchListeners = new Set<() => void>()
  // Once is enough: a broken synth would otherwise log on every click.
  const report = (error: unknown): void => {
    if (reported) return
    reported = true
    console.error('Audio error; editing continues without sound.', error)
  }
  const setStatus = (status: AudioStatus): void => {
    useAudioStore.setState({ status })
  }

  /** Throws if the file can't be used, after releasing the engine made for it. */
  const loadInto = async (bytes: ArrayBuffer) => {
    const engine = contained(await deps.createEngine(), report)
    try {
      const { keyRange } = await withinLimit(engine.loadSoundfont(bytes))
      if (import.meta.env.DEV) console.info('Soundfont key range', keyRange)
      return { engine, keyRange }
    } catch (error) {
      engine.dispose()
      throw error
    }
  }

  const use = ({ engine, keyRange }: Awaited<ReturnType<typeof loadInto>>): void => {
    auditioner = createAuditioner(engine, (cb, ms) => setTimeout(cb, ms))
    loaded = engine
    useAudioStore.setState({ status: 'ready', keyRange })
  }

  const load = async (builtIn = false): Promise<void> => {
    setStatus('loading')
    try {
      const file = await deps.readSoundfont(builtIn)
      if (!file.ok) {
        // The built-in file: there's nothing left to fall back on.
        console.error(`The built-in soundfont is ${file.reason}; note previews are silent.`)
        setStatus(file.reason === 'missing' ? 'missing' : 'failed')
        return
      }
      if (file.fellBack) useAudioStore.setState({ soundfontProblem: file.fellBack })
      try {
        use(await loadInto(file.bytes))
      } catch (error) {
        if (file.builtIn) throw error
        console.error("The user's soundfont can't be used.", error)
        useAudioStore.setState({ soundfontProblem: 'unreadable' })
        await load(true)
      }
    } catch (error) {
      report(error)
      setStatus('failed')
    }
  }

  const switchSoundfont = async (bytes: ArrayBuffer): Promise<boolean> => {
    const mine = ++switches
    let next: Awaited<ReturnType<typeof loadInto>>
    try {
      next = await loadInto(bytes)
    } catch (error) {
      console.error("The chosen soundfont can't be used.", error)
      return false
    }
    // A first load still going would otherwise put its own engine back later.
    await started
    if (mine !== switches) {
      next.engine.dispose()
      return false
    }
    for (const cb of [...switchListeners]) cb()
    const old = loaded
    auditioner?.stop()
    use(next)
    old?.dispose()
    started = Promise.resolve()
    useAudioStore.setState({ soundfontProblem: null })
    return true
  }

  const startAudio = (): Promise<void> => {
    started ??= load()
    return started
  }

  return {
    startAudio,
    playbackEngine: async () => {
      await startAudio()
      return loaded ?? (silent ??= createSilentEngine())
    },
    switchSoundfont,
    onEngineSwitch: (cb) => {
      switchListeners.add(cb)
      return () => {
        switchListeners.delete(cb)
      }
    },
    audition: (ids) => {
      const { status, previewNotes } = useAudioStore.getState()
      const project = useProjectStore.getState().project
      if (status !== 'ready' || !previewNotes || !auditioner || !project || ids.length === 0) {
        return
      }
      // A preview over the music would be confusing.
      if (loaded?.playing) return
      try {
        const wanted = new Set(ids)
        const notes = project.tracks.flatMap((t) => t.notes).filter((n) => wanted.has(n.id))
        auditioner.play(notes, project)
      } catch (error) {
        report(error)
      }
    },
    playInput: (input) => {
      /** Keys that are down, with whether they sound yet. */
      const held = new Map<number, boolean>()
      const sound = (pitch: number, velocity: number): void => {
        held.set(pitch, true)
        // Previews share the engine's notes, so one that ends would cut this key short.
        auditioner?.stop()
        loaded?.noteOn(pitch, velocity)
      }
      const off = input.subscribe({
        noteOn: (pitch, velocity) => {
          held.set(pitch, false)
          if (loaded) {
            sound(pitch, velocity)
            return
          }
          // Heard as soon as the piano has loaded, unless the key is up again by then.
          void startAudio().then(() => {
            if (loaded && held.get(pitch) === false) sound(pitch, velocity)
          })
        },
        noteOff: (pitch) => {
          held.delete(pitch)
          loaded?.noteOff(pitch)
        },
      })
      return () => {
        off()
        for (const pitch of held.keys()) loaded?.noteOff(pitch)
        held.clear()
      }
    },
  }
}

const controller = createAudioController({
  // Loaded on demand so the synth library stays out of the startup bundle.
  createEngine: async () => (await import('../audio/spessasynth-engine')).createSpessasynthEngine(),
  readSoundfont: (builtIn) => soundfontReceiver.read(builtIn),
})

/** Loads the soundfont; call it from a user gesture. Later calls reuse the first. */
export const startAudio = controller.startAudio
export const playbackEngine = controller.playbackEngine
export const switchSoundfont = controller.switchSoundfont
export const onEngineSwitch = controller.onEngineSwitch
/** Plays the given notes briefly, when audio is ready and Preview Note Audio is on. */
export const audition = controller.audition
export const playInput = controller.playInput

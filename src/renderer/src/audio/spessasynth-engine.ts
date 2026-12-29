// The AudioEngine on spessasynth_lib's AudioWorklet synthesizer. Names follow the
// installed 4.4.12 README and type declarations (WorkletSynthesizer, soundBankManager).
import { WorkletSynthesizer } from 'spessasynth_lib'
// Emitted into the build's assets and loaded from 'self', never inlined or fetched.
import processorUrl from 'spessasynth_lib/dist/spessasynth_processor.min.js?url'
import type { AudioEngine, SoundfontInfo } from './engine'
import { checkSoundfont } from './check-soundfont'
import { readKeyRange } from './key-range'
import { createTransport } from './transport'

// Every preview plays on one channel; its default program is the piano (bank 0, program 0).
const CHANNEL = 0
// Playback takes channels 1–8 in turn, one per run, so previews and what is left in the
// synth's queue from the last run can't touch the notes of this one. Channel 9 is drums.
const PLAYBACK_CHANNELS = 8
const channelOf = (run: number): number => 1 + (run % PLAYBACK_CHANNELS)
const BANK_ID = 'main'
/** MIDI's channel volume. The synth fades to a new value, so changing it never clicks. */
const CHANNEL_VOLUME = 7
const DEFAULT_VOLUME = 100

/**
 * The most unpacked audio the synth keeps, in bytes; past it, what was played longest ago
 * is unpacked again when needed. The bundled piano takes 240 MB in all.
 */
const UNPACKED_BUDGET = 1024 * 1024 * 1024

const asError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error))

/**
 * Create it in a pointer or key handler: the AudioContext is made on the first
 * load, and Chromium lets audio start only after a user gesture.
 */
export const createSpessasynthEngine = (): AudioEngine => {
  let context: AudioContext | null = null
  let synth: WorkletSynthesizer | null = null
  let ready = false

  const transport = createTransport({
    now: () => context?.currentTime ?? 0,
    frameNow: () => performance.now(),
    // 0 or missing until the output runs, and on some systems always.
    latency: () => context?.outputLatency || 0,
    noteOn: (run, pitch, velocity, time) => {
      synth?.noteOn(channelOf(run), pitch, velocity, { time })
    },
    noteOff: (run, pitch, time) => {
      synth?.noteOff(channelOf(run), pitch, { time })
    },
    muteRun: (run, time) => {
      synth?.controllerChange(channelOf(run), CHANNEL_VOLUME, 0, { time })
    },
    unmuteRun: (run) => {
      synth?.controllerChange(channelOf(run), CHANNEL_VOLUME, DEFAULT_VOLUME)
    },
    setTimer: (cb, ms) => {
      const timer = setTimeout(cb, ms)
      return () => {
        clearTimeout(timer)
      }
    },
  })
  const onVisibility = (): void => {
    transport.setHidden(document.hidden)
  }
  document.addEventListener('visibilitychange', onVisibility)
  // It may have been hidden while the soundfont was being read.
  onVisibility()

  return {
    get ready() {
      return ready
    },
    get playing() {
      return transport.playing
    },
    setSource: transport.setSource,
    play: (fromTick) => {
      // The system may have suspended it, e.g. while the computer slept.
      if (context?.state === 'suspended') void context.resume()
      transport.play(fromTick)
    },
    pause: transport.pause,
    seek: transport.seek,
    positionTick: transport.positionTick,
    onEnded: transport.onEnded,
    setMuted: transport.setMuted,
    holdAt: transport.holdAt,
    async loadSoundfont(bytes: ArrayBuffer): Promise<SoundfontInfo> {
      const refusal = checkSoundfont(bytes)
      if (refusal !== null) throw new Error(refusal)
      // Read before the synth takes the buffer: addSoundBank transfers (detaches) it.
      const keyRange = readKeyRange(bytes)
      if (!keyRange) throw new Error('The soundfont has no playable piano preset.')
      try {
        if (!context) {
          context = new AudioContext()
          await context.audioWorklet.addModule(processorUrl)
          synth = new WorkletSynthesizer(context, { decodedSampleBudget: UNPACKED_BUDGET })
          synth.connect(context.destination)
        }
        if (!synth) throw new Error('The synthesizer was not created.')
        await synth.isReady
        await synth.soundBankManager.addSoundBank(bytes, BANK_ID)
        if (context.state === 'suspended') await context.resume()
        ready = true
        return { name: BANK_ID, keyRange }
      } catch (error) {
        throw asError(error)
      }
    },
    noteOn(pitch, velocity) {
      synth?.noteOn(CHANNEL, pitch, velocity)
    },
    noteOff(pitch) {
      synth?.noteOff(CHANNEL, pitch)
    },
    allNotesOff() {
      synth?.stopAll()
    },
    dispose() {
      ready = false
      transport.dispose()
      document.removeEventListener('visibilitychange', onVisibility)
      synth?.destroy()
      synth = null
      void context?.close()
      context = null
    },
  }
}

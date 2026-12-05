// The AudioEngine on spessasynth_lib's AudioWorklet synthesizer. Names follow the
// installed 4.4.12 README and type declarations (WorkletSynthesizer, soundBankManager).
import { WorkletSynthesizer } from 'spessasynth_lib'
// Emitted into the build's assets and loaded from 'self', never inlined or fetched.
import processorUrl from 'spessasynth_lib/dist/spessasynth_processor.min.js?url'
import type { AudioEngine, SoundfontInfo } from './engine'
import { readKeyRange } from './key-range'

// Every preview plays on one channel; its default program is the piano (bank 0, program 0).
const CHANNEL = 0
const BANK_ID = 'main'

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

  return {
    get ready() {
      return ready
    },
    async loadSoundfont(bytes: ArrayBuffer): Promise<SoundfontInfo> {
      // Read before the synth takes the buffer: addSoundBank transfers (detaches) it.
      const keyRange = readKeyRange(bytes)
      if (!keyRange) throw new Error('The soundfont has no playable piano preset.')
      try {
        if (!context) {
          context = new AudioContext()
          await context.audioWorklet.addModule(processorUrl)
          synth = new WorkletSynthesizer(context)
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
      synth?.destroy()
      synth = null
      void context?.close()
      context = null
    },
  }
}

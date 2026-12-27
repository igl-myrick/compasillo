// Playback without sound, for when the soundfont is missing or audio fails: the
// playhead and Showcase still run.
import type { AudioEngine } from './engine'
import { createTransport } from './transport'

export const createSilentEngine = (): AudioEngine => {
  const transport = createTransport({
    now: () => performance.now() / 1000,
    frameNow: () => performance.now(),
    latency: () => 0,
    noteOn: () => undefined,
    noteOff: () => undefined,
    muteRun: () => undefined,
    unmuteRun: () => undefined,
    setTimer: (cb, ms) => {
      const timer = setTimeout(cb, ms)
      return () => {
        clearTimeout(timer)
      }
    },
  })
  return Object.assign(transport, {
    ready: false,
    loadSoundfont: () => Promise.reject(new Error('This engine makes no sound.')),
    noteOn: () => undefined,
    noteOff: () => undefined,
    allNotesOff: () => undefined,
  })
}

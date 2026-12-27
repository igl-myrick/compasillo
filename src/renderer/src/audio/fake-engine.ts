import type { AudioEngine, PlaybackSource } from './engine'
import { createManualTime, type ManualTime } from './manual-time'
import { createTransport } from './transport'

export type FakeEngineEvent = ['on', number, number] | ['off', number]

export type FakeEngine = AudioEngine & {
  /** Notes sent through noteOn and noteOff (previews). */
  events: FakeEngineEvent[]
  /** Pitches playback has started. */
  played: number[]
  /** Every source it was given. */
  sources: PlaybackSource[]
  time: ManualTime
  ready: boolean
}

/** Records what would have sounded; playback runs on a clock that tests move. */
export const createFakeEngine = (): FakeEngine => {
  const events: FakeEngineEvent[] = []
  const played: number[] = []
  const sources: PlaybackSource[] = []
  const time = createManualTime()
  const transport = createTransport({
    now: time.now,
    frameNow: () => time.now() * 1000,
    latency: () => 0,
    noteOn: (_run, pitch) => void played.push(pitch),
    noteOff: () => undefined,
    muteRun: () => undefined,
    unmuteRun: () => undefined,
    setTimer: time.setTimer,
  })
  const setSource = transport.setSource
  return Object.assign(transport, {
    events,
    played,
    sources,
    time,
    ready: true,
    setSource: (source: PlaybackSource) => {
      sources.push(source)
      setSource(source)
    },
    loadSoundfont: () => Promise.resolve({ name: 'fake', keyRange: { low: 21, high: 108 } }),
    noteOn: (pitch: number, velocity: number) => void events.push(['on', pitch, velocity]),
    noteOff: (pitch: number) => void events.push(['off', pitch]),
    allNotesOff: () => undefined,
  })
}

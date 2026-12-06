import type { AudioEngine } from './engine'

export type FakeEngineEvent = ['on', number, number] | ['off', number]

/** Records calls so tests can assert on what would have sounded. */
export const createFakeEngine = (): AudioEngine & {
  events: FakeEngineEvent[]
  ready: boolean
} => {
  const events: FakeEngineEvent[] = []
  return {
    events,
    ready: true,
    loadSoundfont: () => Promise.resolve({ name: 'fake', keyRange: { low: 21, high: 108 } }),
    noteOn: (pitch, velocity) => void events.push(['on', pitch, velocity]),
    noteOff: (pitch) => void events.push(['off', pitch]),
    allNotesOff: () => undefined,
    dispose: () => undefined,
  }
}

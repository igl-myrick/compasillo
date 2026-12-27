import { writeMidi, type MidiEvent } from 'midi-file'

/** Events with absolute ticks; the builder sorts them and adds deltas and the end of track. */
export type TestEvent = { tick: number } & Record<string, unknown>

export const buildMidi = ({
  format = 1,
  ppq = 480,
  tracks,
}: {
  format?: 0 | 1
  ppq?: number
  tracks: TestEvent[][]
}): Uint8Array => {
  const written = tracks.map((events) => {
    let last = 0
    const sorted = [...events].sort((a, b) => a.tick - b.tick)
    const timed = sorted.map(({ tick, ...event }) => {
      const deltaTime = tick - last
      last = tick
      return { deltaTime, ...event }
    })
    return [...timed, { deltaTime: 0, meta: true, type: 'endOfTrack' }] as MidiEvent[]
  })
  const header = { format, numTracks: tracks.length, ticksPerBeat: ppq }
  return Uint8Array.from(writeMidi({ header, tracks: written }))
}

export const note = (
  pitch: number,
  start: number,
  end: number,
  { channel = 0, velocity = 80 }: { channel?: number; velocity?: number } = {},
): TestEvent[] => [
  { tick: start, type: 'noteOn', channel, noteNumber: pitch, velocity },
  { tick: end, type: 'noteOff', channel, noteNumber: pitch, velocity: 0 },
]

export const pedal = (tick: number, value: number, channel = 0): TestEvent => ({
  tick,
  type: 'controller',
  channel,
  controllerType: 64,
  value,
})

export const name = (text: string): TestEvent => ({ tick: 0, type: 'trackName', text })

export const tempo = (tick: number, bpm: number): TestEvent => ({
  tick,
  type: 'setTempo',
  microsecondsPerBeat: Math.round(60_000_000 / bpm),
})

export const meter = (tick: number, numerator: number, denominator: number): TestEvent => ({
  tick,
  type: 'timeSignature',
  numerator,
  denominator,
  metronome: 24,
  thirtyseconds: 8,
})

export const key = (tick: number, accidentals: number, minor = false): TestEvent => ({
  tick,
  type: 'keySignature',
  key: accidentals,
  scale: minor ? 1 : 0,
})

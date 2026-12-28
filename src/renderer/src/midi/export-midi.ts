// A project as a Standard MIDI File (§6). Beat groups, composer, arranger and the
// Showcase settings have no place in one and are left out.
import { writeMidi, type MidiEvent } from 'midi-file'
import { PPQ } from '@shared/constants'
import { TONICS } from '@shared/project-schema'
import { microsPerQuarter } from '../model/time/tempo'
import type { Hand, KeyChange, Note, Project } from '../model/types'

// MidiEvent is a union, and a plain Omit would keep only what all its members share.
type WithTick<T> = T extends unknown ? Omit<T, 'deltaTime'> & { tick: number } : never
type TimedEvent = WithTick<MidiEvent>

/** Import reads these names back as hands. */
const HAND_TRACKS: readonly { hand: Hand; name: string }[] = [
  { hand: 'right', name: 'Right Hand' },
  { hand: 'left', name: 'Left Hand' },
  { hand: null, name: 'Unassigned' },
]

const DRUM_CHANNEL = 9
const CHANNELS = Array.from({ length: 16 }, (_, i) => i).filter((c) => c !== DRUM_CHANNEL)
const PIANO = 0

/** midi-file writes one byte per character, so each UTF-8 byte becomes a character. */
const utf8 = (text: string): string =>
  Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join('')

const trackName = (text: string): TimedEvent => ({
  tick: 0,
  meta: true,
  type: 'trackName',
  text: utf8(text),
})

const accidentals = ({ tonic, mode }: KeyChange): number =>
  (TONICS[mode] as readonly string[]).indexOf(tonic) - 7

/** The first track: the title and everything that applies to all hands. */
const changeEvents = (project: Project): TimedEvent[] => [
  trackName(project.title),
  ...project.tempoChanges.map(({ tick, bpm }): TimedEvent => ({
    tick,
    meta: true,
    type: 'setTempo',
    microsecondsPerBeat: microsPerQuarter(bpm),
  })),
  ...project.meterChanges.map(({ tick, numerator, denominator }): TimedEvent => ({
    tick,
    meta: true,
    type: 'timeSignature',
    numerator,
    denominator,
    // A metronome click per beat, at MIDI's 24 clocks a quarter note.
    metronome: 96 / denominator,
    thirtyseconds: 8,
  })),
  ...project.keyChanges.map((key): TimedEvent => ({
    tick: key.tick,
    meta: true,
    type: 'keySignature',
    key: accidentals(key),
    scale: key.mode === 'minor' ? 1 : 0,
  })),
]

const noteEvents = (name: string, channel: number, notes: readonly Note[]): TimedEvent[] => [
  trackName(name),
  { tick: 0, type: 'programChange', channel, programNumber: PIANO },
  // Ends come before starts, and sorting keeps that order within a tick. Otherwise a
  // repeated note would be ended by the one before it.
  ...notes.map(({ pitch, startTick, durationTicks }): TimedEvent => ({
    tick: startTick + durationTicks,
    type: 'noteOff',
    channel,
    noteNumber: pitch,
    velocity: 0,
  })),
  ...notes.map(({ pitch, startTick, velocity }): TimedEvent => ({
    tick: startTick,
    type: 'noteOn',
    channel,
    noteNumber: pitch,
    velocity,
  })),
]

const HEADER_BYTES = 14
const CHUNK_HEAD_BYTES = 8
const BATCH = 256

/**
 * One track's events as bytes. midi-file copies everything written so far for each
 * longer gap, which takes seconds from about 10,000 notes, so it gets a few at a time.
 */
const eventBytes = (events: readonly MidiEvent[]): number[][] => {
  const batches: number[][] = []
  for (let i = 0; i < events.length; i += BATCH) {
    const file = writeMidi({
      header: { format: 1, numTracks: 1, ticksPerBeat: PPQ },
      tracks: [events.slice(i, i + BATCH)],
    })
    batches.push(file.slice(HEADER_BYTES + CHUNK_HEAD_BYTES))
  }
  return batches
}

const trackChunk = (events: readonly TimedEvent[]): Uint8Array => {
  let last = 0
  const timed = [...events]
    .sort((a, b) => a.tick - b.tick)
    .map(({ tick, ...event }) => {
      const deltaTime = tick - last
      last = tick
      return { ...event, deltaTime }
    })
  timed.push({ deltaTime: 0, meta: true, type: 'endOfTrack' })
  const batches = eventBytes(timed)
  const length = batches.reduce((sum, b) => sum + b.length, 0)
  const chunk = new Uint8Array(CHUNK_HEAD_BYTES + length)
  chunk.set(new TextEncoder().encode('MTrk'))
  new DataView(chunk.buffer).setUint32(4, length)
  let at = CHUNK_HEAD_BYTES
  for (const batch of batches) {
    chunk.set(batch, at)
    at += batch.length
  }
  return chunk
}

export const exportMidi = (project: Project): Uint8Array => {
  const several = project.tracks.length > 1
  const parts = project.tracks.flatMap((track) =>
    HAND_TRACKS.map(({ hand, name }) => ({
      name: several ? `${track.name} ${name}` : name,
      notes: track.notes.filter((n) => n.hand === hand),
    })).filter((part) => part.notes.length > 0),
  )
  const chunks = [
    changeEvents(project),
    ...parts.map(({ name, notes }, i) =>
      noteEvents(name, CHANNELS[i % CHANNELS.length] ?? 0, notes),
    ),
  ].map(trackChunk)

  const header = writeMidi({
    header: { format: 1, numTracks: chunks.length, ticksPerBeat: PPQ },
    tracks: chunks.map(() => []),
  }).slice(0, HEADER_BYTES)
  const file = new Uint8Array(HEADER_BYTES + chunks.reduce((sum, c) => sum + c.length, 0))
  file.set(header)
  let at = HEADER_BYTES
  for (const chunk of chunks) {
    file.set(chunk, at)
    at += chunk.length
  }
  return file
}

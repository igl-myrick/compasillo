import { describe, expect, it } from 'vitest'
import { readSong, type Song } from './read-song'
import {
  buildMidi,
  key,
  meter,
  name,
  note,
  pedal,
  tempo,
  type TestEvent,
} from './testing/build-midi'

const read = (tracks: TestEvent[][], format?: 0 | 1): Song => {
  const result = readSong(buildMidi(format === undefined ? { tracks } : { tracks, format }))
  if (!result.ok) throw new Error(result.error)
  return result.song
}

const unreadable = { ok: false, error: 'unreadable' }

/** A valid file with some of its bytes replaced. */
const patched = (at: number, ...bytes: number[]): Uint8Array => {
  const file = buildMidi({ tracks: [note(60, 0, 480)] })
  file.set(bytes, at)
  return file
}

/** A header and one track holding exactly these bytes. */
const rawTrack = (...body: number[]): Uint8Array =>
  Uint8Array.from([
    ...[0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 1, 1, 0xe0],
    ...[0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, body.length],
    ...body,
  ])

describe('notes', () => {
  it('pairs touching notes of one pitch', () => {
    const { notes } = read([[...note(60, 0, 480), ...note(60, 480, 600, { velocity: 50 })]])
    expect(notes).toEqual([
      { part: 0, pitch: 60, velocity: 80, startTick: 0, endTick: 480 },
      { part: 0, pitch: 60, velocity: 50, startTick: 480, endTick: 600 },
    ])
  })

  it('pairs a note-on written before the note-off at the same tick, first in first out', () => {
    const on = (tick: number) => ({
      tick,
      type: 'noteOn',
      channel: 0,
      noteNumber: 60,
      velocity: 80,
    })
    const off = (tick: number) => ({
      tick,
      type: 'noteOff',
      channel: 0,
      noteNumber: 60,
      velocity: 0,
    })
    const { notes } = read([[on(0), on(480), off(480), off(600)]])
    expect(notes.map((n) => [n.startTick, n.endTick])).toEqual([
      [0, 480],
      [480, 600],
    ])
  })

  it('ends a note at a note-on with velocity 0', () => {
    const { notes } = read([
      [
        { tick: 0, type: 'noteOn', channel: 0, noteNumber: 60, velocity: 80 },
        { tick: 240, type: 'noteOn', channel: 0, noteNumber: 60, velocity: 0 },
      ],
    ])
    expect(notes).toMatchObject([{ startTick: 0, endTick: 240 }])
  })

  it('ends an unreleased note at the last event', () => {
    const song = read([
      [{ tick: 0, type: 'noteOn', channel: 0, noteNumber: 60, velocity: 80 }, ...note(64, 0, 960)],
    ])
    expect(song.lastTick).toBe(960)
    expect(song.notes.find((n) => n.pitch === 60)?.endTick).toBe(960)
  })

  it('leaves out and counts channel 10', () => {
    const song = read([[...note(60, 0, 480), ...note(36, 0, 10, { channel: 9 })]])
    expect(song.notes).toHaveLength(1)
    expect(song.drumNotes).toBe(1)
  })

  it('refuses a file with only drums', () => {
    expect(readSong(buildMidi({ tracks: [note(36, 0, 10, { channel: 9 })] }))).toEqual({
      ok: false,
      error: 'no-notes',
    })
  })
})

describe('parts', () => {
  it('makes one part per channel in a track, with the track’s name', () => {
    const song = read([[name('Piano'), ...note(60, 0, 480), ...note(48, 0, 480, { channel: 1 })]])
    expect(song.parts).toEqual([
      { name: 'Piano', channel: 0 },
      { name: 'Piano', channel: 1 },
    ])
    expect(song.notes.map((n) => [n.part, n.pitch])).toEqual([
      [0, 60],
      [1, 48],
    ])
  })

  it('gives a track without notes no part, but reads its changes', () => {
    const song = read([
      [name('Conductor'), tempo(0, 100), meter(0, 3, 4), key(0, -3)],
      [name('Right'), ...note(60, 0, 480)],
    ])
    expect(song.parts).toEqual([{ name: 'Right', channel: 0 }])
    expect(song.tempos).toEqual([{ tick: 0, bpm: 100 }])
    expect(song.meters).toEqual([{ tick: 0, numerator: 3, denominator: 4 }])
    expect(song.keys).toEqual([{ tick: 0, accidentals: -3, mode: 'major' }])
  })

  it('reads the format', () => {
    expect(read([note(60, 0, 480)], 0).format).toBe(0)
  })
})

describe('changes', () => {
  it('merges tracks in tick order, keeping file order at one tick', () => {
    const song = read([[tempo(960, 100)], [tempo(0, 60), tempo(960, 75), ...note(60, 0, 480)]])
    expect(song.tempos).toEqual([
      { tick: 0, bpm: 60 },
      { tick: 960, bpm: 100 },
      { tick: 960, bpm: 75 },
    ])
  })

  it('reads minor keys and ignores impossible ones', () => {
    const song = read([[key(0, 0, true), key(480, 9), ...note(60, 0, 480)]])
    expect(song.keys).toEqual([{ tick: 0, accidentals: 0, mode: 'minor' }])
  })

  it('keeps the pedal’s channel, and 64 is down', () => {
    const song = read([[pedal(0, 64, 2), pedal(240, 63, 2)], note(60, 0, 480)])
    expect(song.pedal).toEqual([
      { channel: 2, tick: 0, down: true },
      { channel: 2, tick: 240, down: false },
    ])
  })
})

describe('files that can’t be read', () => {
  it.each<[string, Uint8Array]>([
    ['an empty file', new Uint8Array()],
    ['a text file', new TextEncoder().encode('This is not a MIDI file at all.')],
    ['a PPQ of 0', patched(12, 0, 0)],
    ['video-frame timing', patched(12, 0xe7, 0x28)],
    ['format 2', patched(8, 0, 2)],
    ['a note above 127', rawTrack(0, 0x90, 0xc8, 0x40, 0, 0xff, 0x2f, 0)],
    // The length wraps to a negative number, which would send the parser backwards forever.
    ['a length that wraps', rawTrack(0, 0xff, 1, 0xff, 0xff, 0xff, 0xff, 0x78)],
  ])('refuses %s', (_name, bytes) => {
    expect(readSong(bytes)).toEqual(unreadable)
  })

  it('refuses a file cut off inside a note', () => {
    const file = buildMidi({ tracks: [note(60, 0, 100)] })
    // Ends with: delta, 0x80, pitch, velocity, then the 4-byte end of track.
    expect(readSong(file.slice(0, -5))).toEqual(unreadable)
  })
})

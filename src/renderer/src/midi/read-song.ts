// The only reader of MIDI files. Everything here is in the file's own ticks.
import { parseMidi, type MidiEvent } from 'midi-file'

export type SongNote = {
  /** An index into `Song.parts`. */
  part: number
  pitch: number
  velocity: number
  startTick: number
  endTick: number
}

/** One channel within one MIDI track. */
export type SongPart = { name: string; channel: number }

export type Song = {
  format: 0 | 1
  ppq: number
  /** Only parts with notes, in file order. */
  parts: SongPart[]
  notes: SongNote[]
  /** Sorted by tick. The pedal applies to its own channel, across all tracks. */
  pedal: { channel: number; tick: number; down: boolean }[]
  tempos: { tick: number; bpm: number }[]
  meters: { tick: number; numerator: number; denominator: number }[]
  /** `accidentals` runs from −7 (flats) to 7 (sharps). */
  keys: { tick: number; accidentals: number; mode: 'major' | 'minor' }[]
  lastTick: number
  drumNotes: number
}

export type ReadError = 'unreadable' | 'no-notes'

const DRUM_CHANNEL = 9
const SUSTAIN = 64

/** A damaged length can wrap to a negative number, which would send midi-file backwards forever. */
class ForwardBytes extends Uint8Array {
  override slice(start = 0, end = this.length): Uint8Array<ArrayBuffer> {
    if (end < start) throw new RangeError('Negative length in a MIDI file')
    return super.slice(start, end)
  }
}

/** midi-file reads past the end of a cut-off file without an error, leaving numbers missing. */
const isWhole = (event: MidiEvent): boolean =>
  event.deltaTime >= 0 && !Object.values(event).some((v) => v === undefined || Number.isNaN(v))

const isByte = (value: number): boolean => value <= 127

const byTick = (a: { tick: number }, b: { tick: number }): number => a.tick - b.tick

/** Null when the file is damaged or isn't one this app reads. */
const parse = (bytes: Uint8Array): Song | null => {
  const { header, tracks } = parseMidi(new ForwardBytes(bytes))
  const { format, ticksPerBeat: ppq } = header
  if ((format !== 0 && format !== 1) || !ppq) return null

  const song: Song = {
    format,
    ppq,
    parts: [],
    notes: [],
    pedal: [],
    tempos: [],
    meters: [],
    keys: [],
    lastTick: 0,
    drumNotes: 0,
  }
  const unreleased: SongNote[] = []

  for (const events of tracks) {
    const name = events.find((e) => e.type === 'trackName')?.text ?? ''
    const partOfChannel = new Map<number, number>()
    /** Sounding notes by channel and pitch, oldest first. */
    const sounding = new Map<number, SongNote[]>()
    let tick = 0
    for (const event of events) {
      if (!isWhole(event)) return null
      tick += event.deltaTime
      switch (event.type) {
        case 'noteOn': {
          const { channel, noteNumber: pitch, velocity } = event
          if (!isByte(pitch) || !isByte(velocity)) return null
          if (channel === DRUM_CHANNEL) {
            song.drumNotes++
            break
          }
          let part = partOfChannel.get(channel)
          if (part === undefined) {
            part = song.parts.push({ name, channel }) - 1
            partOfChannel.set(channel, part)
          }
          const note: SongNote = { part, pitch, velocity, startTick: tick, endTick: tick }
          song.notes.push(note)
          const slot = channel * 128 + pitch
          const queue = sounding.get(slot)
          if (queue) queue.push(note)
          else sounding.set(slot, [note])
          break
        }
        case 'noteOff': {
          const note = sounding.get(event.channel * 128 + event.noteNumber)?.shift()
          if (note) note.endTick = tick
          break
        }
        case 'controller':
          if (event.controllerType === SUSTAIN) {
            song.pedal.push({ channel: event.channel, tick, down: event.value >= 64 })
          }
          break
        case 'setTempo':
          if (event.microsecondsPerBeat > 0) {
            song.tempos.push({ tick, bpm: 60_000_000 / event.microsecondsPerBeat })
          }
          break
        case 'timeSignature':
          song.meters.push({ tick, numerator: event.numerator, denominator: event.denominator })
          break
        case 'keySignature':
          if (Math.abs(event.key) <= 7) {
            song.keys.push({
              tick,
              accidentals: event.key,
              mode: event.scale === 1 ? 'minor' : 'major',
            })
          }
          break
      }
    }
    for (const queue of sounding.values()) unreleased.push(...queue)
    song.lastTick = Math.max(song.lastTick, tick)
  }
  for (const note of unreleased) note.endTick = song.lastTick

  // Sorting is stable, so changes at one tick stay in file order.
  for (const changes of [song.pedal, song.tempos, song.meters, song.keys]) changes.sort(byTick)
  return song
}

export const readSong = (
  bytes: Uint8Array,
): { ok: true; song: Song } | { ok: false; error: ReadError } => {
  let song: Song | null
  try {
    song = parse(bytes)
  } catch {
    // midi-file throws plain strings, which say nothing a user could act on.
    song = null
  }
  if (!song) return { ok: false, error: 'unreadable' }
  if (song.notes.length === 0) return { ok: false, error: 'no-notes' }
  return { ok: true, song }
}

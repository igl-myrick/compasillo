import { parseMidi } from 'midi-file'
import { describe, expect, it } from 'vitest'
import { MAX_TICK, PPQ } from '@shared/constants'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import type { Hand, NewNote, Project, Track } from '../model/types'
import { exportMidi } from './export-midi'
import { readSong } from './read-song'

const n = (pitch: number, startTick: number, durationTicks: number, hand: Hand): NewNote => ({
  pitch,
  startTick,
  durationTicks,
  velocity: 80,
  hand,
})

const project = (notes: NewNote[], changes: Partial<Project> = {}): Project => {
  const newId = sequentialIds('p')
  const base = createProject({ title: 'Song', layout: 128 }, newId)
  return {
    ...base,
    tracks: base.tracks.map((t) => ({ ...t, notes: notes.map((x) => ({ id: newId(), ...x })) })),
    ...changes,
  }
}

const song = (p: Project) => {
  const read = readSong(exportMidi(p))
  if (!read.ok) throw new Error(read.error)
  return read.song
}

const trackNames = (p: Project): (string | undefined)[] =>
  parseMidi(exportMidi(p)).tracks.map((t) => t.find((e) => e.type === 'trackName')?.text)

const C = n(60, 0, 480, 'right')

describe('exportMidi', () => {
  it('writes the changes first, then a track and channel per hand', () => {
    const p = project([n(50, 0, 480, null), n(48, 0, 480, 'left'), C])
    const { header } = parseMidi(exportMidi(p))
    expect(header).toMatchObject({ format: 1, numTracks: 4, ticksPerBeat: PPQ })
    expect(trackNames(p)).toEqual(['Song', 'Right Hand', 'Left Hand', 'Unassigned'])
    expect(song(p).parts).toEqual([
      { name: 'Right Hand', channel: 0 },
      { name: 'Left Hand', channel: 1 },
      { name: 'Unassigned', channel: 2 },
    ])
  })

  it('leaves out hands without notes', () => {
    expect(trackNames(project([C]))).toEqual(['Song', 'Right Hand'])
  })

  it('names the parts of several tracks and never uses the drum channel', () => {
    const p = project([C, n(48, 0, 480, 'left'), n(50, 0, 480, null)])
    const [first] = p.tracks
    if (!first) throw new Error('no track')
    const tracks: Track[] = ['One', 'Two', 'Three', 'Four'].map((name) => ({ ...first, name }))
    const { parts } = song({ ...p, tracks })
    expect(parts[3]?.name).toBe('Two Right Hand')
    expect(parts.map((part) => part.channel)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12])
  })

  it('starts every note track with the piano', () => {
    const { tracks } = parseMidi(exportMidi(project([C, n(48, 0, 480, 'left')])))
    for (const track of tracks.slice(1)) {
      expect(track.find((e) => e.type === 'programChange')).toMatchObject({ programNumber: 0 })
    }
  })

  it('writes tempos in whole microseconds, meters and keys', () => {
    const p = project([C], {
      tempoChanges: [
        { tick: 0, bpm: 97.35 },
        { tick: 700, bpm: 10 },
      ],
      meterChanges: [
        { tick: 0, numerator: 8, denominator: 8, groups: [3, 3, 2] },
        { tick: 1920, numerator: 7, denominator: 16 },
      ],
      keyChanges: [
        { tick: 0, tonic: 'Eb', mode: 'major' },
        { tick: 1920, tonic: 'A', mode: 'minor' },
      ],
    })
    const [changes] = parseMidi(exportMidi(p)).tracks
    const tempos = changes?.flatMap((e) => (e.type === 'setTempo' ? [e.microsecondsPerBeat] : []))
    expect(tempos).toEqual([616333, 6_000_000])
    const { meters, keys } = song(p)
    expect(meters).toEqual([
      { tick: 0, numerator: 8, denominator: 8 },
      { tick: 1920, numerator: 7, denominator: 16 },
    ])
    expect(keys).toEqual([
      { tick: 0, accidentals: -3, mode: 'major' },
      { tick: 1920, accidentals: 0, mode: 'minor' },
    ])
  })

  it('writes the title as UTF-8', () => {
    const [written] = trackNames(project([C], { title: 'Für Elise 月光' }))
    const bytes = Uint8Array.from(written ?? '', (c) => c.charCodeAt(0))
    expect(new TextDecoder().decode(bytes)).toBe('Für Elise 月光')
  })

  it('keeps touching notes of one pitch apart', () => {
    const { notes } = song(project([n(60, 480, 480, 'right'), C]))
    expect(notes.map((x) => [x.startTick, x.endTick])).toEqual([
      [0, 480],
      [480, 960],
    ])
  })

  it('reaches the last tick there is', () => {
    const { notes } = song(project([n(60, MAX_TICK - 10, 10, 'right')]))
    expect(notes).toMatchObject([{ startTick: MAX_TICK - 10, endTick: MAX_TICK }])
  })

  it('keeps every velocity', () => {
    const velocities = Array.from({ length: 127 }, (_, i) => i + 1)
    const { notes } = song(
      project(velocities.map((velocity, i) => ({ ...n(60, i * 480, 240, 'right'), velocity }))),
    )
    expect(notes.map((x) => x.velocity)).toEqual(velocities)
  })

  // midi-file's writer alone takes minutes here.
  it('writes 50,000 notes without freezing the window', () => {
    const many = Array.from({ length: 50_000 }, (_, i) =>
      n(36 + (i % 48), i * 120, 240, i % 2 ? 'right' : 'left'),
    )
    const p = project(many)
    const start = Date.now()
    const bytes = exportMidi(p)
    expect(Date.now() - start).toBeLessThan(2000)
    const read = readSong(bytes)
    expect(read.ok && read.song.notes).toHaveLength(50_000)
  })
})

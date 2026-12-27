import { describe, expect, it } from 'vitest'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note, Project } from '../../model/types'
import { thumbnailFrame } from './thumbnail'

const SIZE = { width: 72, height: 48 }
const note = (pitch: number, startTick = 0): Note => ({
  id: `n${String(pitch)}-${String(startTick)}`,
  pitch,
  startTick,
  durationTicks: 480,
  velocity: 80,
  hand: null,
})
const project = (notes: Note[], over: Partial<Project> = {}): Project => {
  const base = createProject({}, sequentialIds('p'))
  return { ...base, tracks: base.tracks.map((t) => ({ ...t, notes })), ...over }
}
const range = (notes: Note[]): [number, number] => {
  const { pitch } = thumbnailFrame(project(notes), SIZE).layout
  return [pitch.low, pitch.high]
}

describe('thumbnailFrame', () => {
  it('shows two whole octaves around notes that fit in one', () => {
    expect(range([note(60), note(67)])).toEqual([48, 71])
  })

  it('shows every octave the notes on screen use', () => {
    expect(range([note(36), note(85)])).toEqual([36, 95])
  })

  it('leaves out notes that aren’t on screen yet', () => {
    expect(range([note(60), note(100, 480 * 100)])).toEqual([48, 71])
  })

  it('stays on the keyboard at both ends', () => {
    expect(range([note(0)])).toEqual([0, 23])
    expect(range([note(127)])).toEqual([108, 127])
  })

  it('shows C3 to B4 with no notes', () => {
    expect(range([])).toEqual([48, 71])
  })

  it('is the moment the first note reaches the keyboard', () => {
    expect(thumbnailFrame(project([note(60, 1920), note(62, 960)]), SIZE).tick).toBe(960)
  })

  it('leaves out the title card, names, lines, bars and glow, and keeps the background', () => {
    const base = project([note(60)])
    const frame = thumbnailFrame(
      {
        ...base,
        showcase: {
          ...base.showcase,
          background: 'ember',
          titleCard: true,
          noteNames: true,
          guideLines: true,
          handBars: true,
          effect: 'keyGlow',
        },
      },
      SIZE,
    )
    expect(frame.project.showcase).toMatchObject({
      background: 'ember',
      titleCard: false,
      noteNames: false,
      guideLines: false,
      handBars: false,
      effect: 'none',
    })
  })

  it('uses the project’s own hand colors', () => {
    const base = project([note(60)])
    const colored = {
      ...base,
      tracks: base.tracks.map((t) => ({ ...t, handColors: { left: '#ff0000' } })),
    }
    expect(thumbnailFrame(colored, SIZE).theme.colors['hand.left']).toBe('#ff0000')
  })

  it('fills the picture, notes above keys', () => {
    const { noteArea, keyboard } = thumbnailFrame(project([note(60)]), SIZE).layout
    expect(noteArea.height).toBeGreaterThan(keyboard.height)
    expect(noteArea.height + keyboard.height).toBe(48)
    expect(keyboard.y).toBe(noteArea.height)
  })
})

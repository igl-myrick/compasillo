import { describe, expect, it } from 'vitest'
import { TONICS } from '@shared/project-schema'
import { displayTonic, keySignature, spellPitch } from './keys'
import type { Key } from './types'

const maj = (tonic: string): Key => ({ tonic, mode: 'major' })
const min = (tonic: string): Key => ({ tonic, mode: 'minor' })

describe('keySignature', () => {
  it.each<[Key, number]>([
    [maj('C'), 0],
    [maj('G'), 1],
    [maj('F'), -1],
    [maj('C#'), 7],
    [maj('Cb'), -7],
    [min('A'), 0],
    [min('Eb'), -6],
    [min('A#'), 7],
  ])('%j → %i', (key, expected) => {
    expect(keySignature(key)).toBe(expected)
  })
})

describe('spellPitch', () => {
  it.each<[number, Key, string]>([
    [66, maj('G'), 'F♯'],
    [65, maj('G'), 'F'],
    [63, maj('Eb'), 'E♭'],
    [61, maj('D'), 'C♯'],
    [61, maj('F'), 'D♭'],
    [70, maj('C'), 'B♭'],
    [68, maj('C'), 'A♭'],
    [68, min('A'), 'G♯'],
    [65, maj('F#'), 'E♯'],
    [71, maj('Gb'), 'C♭'],
    [60, min('C#'), 'B♯'],
  ])('pitch %i in %j → %s', (pitch, key, expected) => {
    expect(spellPitch(pitch, key)).toBe(expected)
  })

  it('always gives a letter with at most one accidental', () => {
    for (const mode of ['major', 'minor'] as const) {
      for (const tonic of TONICS[mode]) {
        for (let pitch = 0; pitch <= 127; pitch++) {
          expect(spellPitch(pitch, { tonic, mode })).toMatch(/^[A-G][♯♭]?$/)
        }
      }
    }
  })
})

describe('displayTonic', () => {
  it('uses real accidentals', () => {
    expect(displayTonic('Bb')).toBe('B♭')
    expect(displayTonic('F#')).toBe('F♯')
    expect(displayTonic('C')).toBe('C')
  })
})

describe('the leading tone in minor keys', () => {
  // The note a semitone below the tonic is named as the raised 7th, unless that
  // would need a double sharp; then no-doubles wins and it keeps its plain letter.
  it.each<[string, number, string]>([
    ['Ab', 7, 'G'],
    ['Eb', 2, 'D'],
    ['Bb', 9, 'A'],
    ['F', 4, 'E'],
    ['C', 11, 'B'],
    ['G', 6, 'F♯'],
    ['D', 1, 'C♯'],
    ['A', 8, 'G♯'],
    ['E', 3, 'D♯'],
    ['B', 10, 'A♯'],
    ['F#', 5, 'E♯'],
    ['C#', 0, 'B♯'],
    ['G#', 7, 'G'],
    ['D#', 2, 'D'],
    ['A#', 9, 'A'],
  ])('%s minor: pitch class %i → %s', (tonic, pitchClass, expected) => {
    expect(spellPitch(60 + pitchClass, min(tonic))).toBe(expected)
  })

  it('leaves other notes outside the key alone', () => {
    expect(spellPitch(66, min('D'))).toBe('G♭')
    expect(spellPitch(61, maj('F'))).toBe('D♭')
  })
})

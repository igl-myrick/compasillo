// Key signatures and note-name spelling (D27). Names have no octave and never a
// double sharp or flat: labels exist to say which key to press.
import { TONICS } from '@shared/project-schema'
import type { Key } from './types'

const SHARP = '♯'
const FLAT = '♭'

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
const NATURAL_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'] as const
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'] as const

const SHARP_CHROMATIC = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const FLAT_CHROMATIC = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
// Signature 0 keys use fixed common choices for notes outside the key.
const C_MAJOR_CHROMATIC = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
const A_MINOR_CHROMATIC = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B']

/** −7 (seven flats) to +7 (seven sharps). TONICS lists each mode from 7 flats up. */
export const keySignature = (key: Key): number => {
  const index = (TONICS[key.mode] as readonly string[]).indexOf(key.tonic)
  if (index < 0) throw new RangeError(`Unknown ${key.mode} key: ${key.tonic}`)
  return index - 7
}

/** Pitch class → name, for the seven notes of the key. */
const diatonicNames = (signature: number): Map<number, string> => {
  const sharpened = new Set<string>(SHARP_ORDER.slice(0, Math.max(0, signature)))
  const flattened = new Set<string>(FLAT_ORDER.slice(0, Math.max(0, -signature)))
  const names = new Map<number, string>()
  for (const letter of LETTERS) {
    const shift = sharpened.has(letter) ? 1 : flattened.has(letter) ? -1 : 0
    const suffix = shift === 1 ? SHARP : shift === -1 ? FLAT : ''
    names.set((NATURAL_PC[letter] + shift + 12) % 12, letter + suffix)
  }
  return names
}

const chromaticTable = (key: Key, signature: number): readonly string[] => {
  if (signature > 0) return SHARP_CHROMATIC
  if (signature < 0) return FLAT_CHROMATIC
  return key.mode === 'major' ? C_MAJOR_CHROMATIC : A_MINOR_CHROMATIC
}

const tonicPitchClass = (tonic: string): number => {
  const letter = tonic[0] as keyof typeof NATURAL_PC
  const shift = tonic[1] === '#' ? 1 : tonic[1] === 'b' ? -1 : 0
  return (NATURAL_PC[letter] + shift + 12) % 12
}

/**
 * In a minor key, the note a semitone below the tonic is the raised 7th, so it is
 * named as the key's 7th raised by one: C♯ in D minor, E♯ in F♯ minor. Where that
 * would need a double sharp (G♯, D♯ and A♯ minor), no-doubles wins: null here, and
 * the note keeps its plain letter.
 */
const leadingTone = (key: Key, pc: number, names: ReadonlyMap<number, string>): string | null => {
  if (key.mode !== 'minor' || pc !== (tonicPitchClass(key.tonic) + 11) % 12) return null
  const seventh = names.get((pc + 11) % 12)
  if (!seventh) return null
  if (seventh.endsWith(FLAT)) return seventh.slice(0, -1)
  if (seventh.endsWith(SHARP)) return null
  return seventh + SHARP
}

export const spellPitch = (pitch: number, key: Key): string => {
  const pc = ((pitch % 12) + 12) % 12
  const signature = keySignature(key)
  const names = diatonicNames(signature)
  return names.get(pc) ?? leadingTone(key, pc, names) ?? chromaticTable(key, signature)[pc] ?? '?'
}

/** ASCII tonic to display form: 'F#' → 'F♯', 'Bb' → 'B♭'. */
export const displayTonic = (tonic: string): string =>
  tonic.replace('#', SHARP).replace(/(?<=^[A-G])b/, FLAT)

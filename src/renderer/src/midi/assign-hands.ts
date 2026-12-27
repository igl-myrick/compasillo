// Which hand plays each imported note (§6 step 5).
import type { Hand } from '../model/types'
import type { Song, SongNote } from './read-song'

/** 'split' whenever any note was split at middle C. */
export type HandSource = 'names' | 'two-parts' | 'split'

const MIDDLE_C = 60

/** Whole words only: "Brighton" is not a right hand. */
const word = (names: string): RegExp => new RegExp(`(?<!\\p{L})(${names})(?!\\p{L})`, 'iu')
const LEFT = word('left|lh|l\\.h')
const RIGHT = word('right|rh|r\\.h')

/** Undefined when the name says nothing, or names both hands. */
const handFromName = (name: string): Hand | undefined => {
  // What our own export calls notes with no hand.
  if (name.trim().toLowerCase() === 'unassigned') return null
  const left = LEFT.test(name)
  if (left === RIGHT.test(name)) return undefined
  return left ? 'left' : 'right'
}

type PartNote = Pick<SongNote, 'part' | 'pitch'>

const averagePitch = (notes: readonly PartNote[], part: number): number => {
  const pitches = notes.filter((n) => n.part === part).map((n) => n.pitch)
  return pitches.reduce((a, b) => a + b, 0) / pitches.length
}

/** `hands` is in note order. */
export const assignHands = ({
  format,
  parts,
  notes,
}: Pick<Song, 'format' | 'parts'> & { notes: readonly PartNote[] }): {
  hands: Hand[]
  source: HandSource
} => {
  // A format 0 file has one track, so its name is the song's.
  const named = parts.map((p) => (format === 0 ? undefined : handFromName(p.name)))
  // Trimming overlaps can leave a part that only doubled another with no notes.
  const used = [...new Set(notes.map((n) => n.part))].sort((a, b) => a - b)
  const [first, second] = used
  const unnamed = used.filter((part) => named[part] === undefined)
  if (first !== undefined && second !== undefined && used.length === 2 && unnamed.length === 2) {
    const right = averagePitch(notes, second) > averagePitch(notes, first) ? second : first
    return { hands: notes.map((n) => (n.part === right ? 'right' : 'left')), source: 'two-parts' }
  }
  return {
    hands: notes.map((n) => {
      const hand = named[n.part]
      return hand === undefined ? (n.pitch >= MIDDLE_C ? 'right' : 'left') : hand
    }),
    source: unnamed.length > 0 ? 'split' : 'names',
  }
}

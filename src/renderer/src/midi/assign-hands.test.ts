import { describe, expect, it } from 'vitest'
import { assignHands } from './assign-hands'
import type { Song } from './read-song'

/** One part per entry: its name and its pitches. */
const song = (
  parts: [name: string, pitches: number[]][],
  format: Song['format'] = 1,
): Pick<Song, 'format' | 'parts' | 'notes'> => ({
  format,
  parts: parts.map(([name], channel) => ({ name, channel })),
  notes: parts.flatMap(([, pitches], part) =>
    pitches.map((pitch) => ({ part, pitch, velocity: 80, startTick: 0, endTick: 480 })),
  ),
})

describe('assignHands', () => {
  it.each([
    ['Left Hand', 'Right Hand'],
    ['LH', 'RH'],
    ['Piano (l.h.)', 'Piano (r.h.)'],
    ['piano_left', 'piano_right'],
  ])('goes by the names %s and %s', (left, right) => {
    // Pitches say the opposite, so only the names can give this answer.
    expect(
      assignHands(
        song([
          [left, [80]],
          [right, [40]],
        ]),
      ),
    ).toEqual({
      hands: ['left', 'right'],
      source: 'names',
    })
  })

  it('gives "Unassigned" no hand', () => {
    expect(
      assignHands(
        song([
          ['Right Hand', [72]],
          ['Unassigned', [60]],
        ]),
      ),
    ).toEqual({
      hands: ['right', null],
      source: 'names',
    })
  })

  it('makes the higher of two unnamed parts the right hand', () => {
    expect(
      assignHands(
        song([
          ['up', [70, 50]],
          ['down', [40, 62]],
        ]),
      ),
    ).toEqual({
      hands: ['right', 'right', 'left', 'left'],
      source: 'two-parts',
    })
    expect(
      assignHands(
        song([
          ['a', [40]],
          ['b', [70]],
        ]),
      ).hands,
    ).toEqual(['left', 'right'])
  })

  it('splits one unnamed part at middle C', () => {
    expect(assignHands(song([['Piano', [59, 60]]]))).toEqual({
      hands: ['left', 'right'],
      source: 'split',
    })
  })

  it('splits the unnamed parts when others are named', () => {
    expect(
      assignHands(
        song([
          ['Left Hand', [72]],
          ['Strings', [59, 60]],
        ]),
      ),
    ).toEqual({
      hands: ['left', 'left', 'right'],
      source: 'split',
    })
  })

  it('takes no hand from a name with both', () => {
    expect(assignHands(song([['Left and right', [59, 60]]])).source).toBe('split')
  })

  it('ignores the song name of a format 0 file', () => {
    expect(assignHands(song([['Left Alone', [59, 60]]], 0)).hands).toEqual(['left', 'right'])
  })

  it.each(['Brighton', 'Cleft', 'Alhambra'])('finds no hand inside "%s"', (name) => {
    expect(assignHands(song([[name, [59, 60]]])).source).toBe('split')
  })
})

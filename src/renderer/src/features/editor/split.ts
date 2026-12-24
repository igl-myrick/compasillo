// Split by pitch (D16): notes below the split go to the left hand, the rest to the right.
import { LAYOUT_RANGES } from '@shared/constants'
import { spellPitch } from '../../model/keys'
import type { Layout } from '../../model/types'

/** Middle C. */
export const DEFAULT_SPLIT_PITCH = 60

/** Keeps at least one key below the split and the split key itself inside the layout. */
export const clampSplitPitch = (pitch: number, layout: Layout): number => {
  const { low, high } = LAYOUT_RANGES[layout]
  return Math.min(high, Math.max(low + 1, pitch))
}

/** "Split at C4": spelled in C major, with the octave (middle C is C4). */
export const splitLabel = (pitch: number): string =>
  `Split at ${spellPitch(pitch, { tonic: 'C', mode: 'major' })}${String(Math.floor(pitch / 12) - 1)}`

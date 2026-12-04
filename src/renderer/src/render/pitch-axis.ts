// How pitches are laid out across the pitch axis. Offsets grow from the low pitch
// upward. Which view uses which axis is a UI decision; both exist so no view's
// code assumes one.

export interface PitchAxis {
  low: number
  high: number
  /** Total length of the axis in pixels. */
  extent: number
  span(pitch: number): { start: number; end: number }
  /** The pitch at an offset, or null outside the axis. */
  pitchAt(offset: number): number | null
}

type Range = { low: number; high: number }

export const isBlackKey = (pitch: number): boolean => [1, 3, 6, 8, 10].includes(pitch % 12)

/** Every pitch gets the same lane. */
export const uniformPitchAxis = ({ low, high }: Range, lanePx: number): PitchAxis => {
  const extent = (high - low + 1) * lanePx
  return {
    low,
    high,
    extent,
    span: (pitch) => ({ start: (pitch - low) * lanePx, end: (pitch - low + 1) * lanePx }),
    pitchAt: (offset) =>
      offset < 0 || offset >= extent ? null : low + Math.floor(offset / lanePx),
  }
}

const BLACK_KEY_WIDTH = 0.6

/**
 * Like a piano keyboard: white keys get equal widths, and each black key is 0.6 of a
 * white key, centered on the boundary between its neighbors.
 */
export const keyboardPitchAxis = ({ low, high }: Range, whiteKeyPx: number): PitchAxis => {
  // whitesBefore[p - low] = white keys in [low, p)
  const whitesBefore: number[] = []
  const whitePitches: number[] = []
  for (let p = low; p <= high; p++) {
    whitesBefore.push(whitePitches.length)
    if (!isBlackKey(p)) whitePitches.push(p)
  }
  const blackPitches: number[] = []
  for (let p = low; p <= high; p++) if (isBlackKey(p)) blackPitches.push(p)

  const extent = whitePitches.length * whiteKeyPx
  const half = (BLACK_KEY_WIDTH * whiteKeyPx) / 2

  const span = (pitch: number) => {
    const start = (whitesBefore[pitch - low] ?? 0) * whiteKeyPx
    return isBlackKey(pitch)
      ? { start: start - half, end: start + half }
      : { start, end: start + whiteKeyPx }
  }

  return {
    low,
    high,
    extent,
    span,
    pitchAt: (offset) => {
      for (const p of blackPitches) {
        const s = span(p)
        if (offset >= s.start && offset < s.end) return p
      }
      if (offset < 0 || offset >= extent) return null
      return whitePitches[Math.floor(offset / whiteKeyPx)] ?? null
    },
  }
}

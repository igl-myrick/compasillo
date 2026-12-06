// How pitches are laid out across the pitch axis. Offsets grow from the low pitch
// upward. Which view uses which axis is a UI decision; both exist so no view's
// code assumes one.

export interface PitchAxis {
  low: number
  high: number
  /** Total length of the axis in pixels. */
  extent: number
  span(pitch: number): { start: number; end: number }
  /** The on-screen key's extent along the axis (white keys: the full front). */
  face(pitch: number): { start: number; end: number }
  /** The pitch at an offset, or null outside the axis. */
  pitchAt(offset: number): number | null
}

type Range = { low: number; high: number }

export const isBlackKey = (pitch: number): boolean => [1, 3, 6, 8, 10].includes(pitch % 12)

/** Every pitch gets the same lane. */
export const uniformPitchAxis = ({ low, high }: Range, lanePx: number): PitchAxis => {
  const extent = (high - low + 1) * lanePx
  const span = (pitch: number) => ({
    start: (pitch - low) * lanePx,
    end: (pitch - low + 1) * lanePx,
  })
  return {
    low,
    high,
    extent,
    span,
    face: span,
    pitchAt: (offset) =>
      offset < 0 || offset >= extent ? null : low + Math.floor(offset / lanePx),
  }
}

const WHITES_PER_OCTAVE = 7

/**
 * Like a piano keyboard, but every pitch gets an equal lane of 7/12 of a white key, so
 * notes in the falling view line up evenly (UI_SPEC §6.7). White keys keep their full
 * front (`face`); black keys' face is their lane. Lanes tile the extent with thin
 * strips left over at both ends, where `pitchAt` returns null.
 */
export const keyboardPitchAxis = ({ low, high }: Range, whiteKeyPx: number): PitchAxis => {
  // whitesBefore[p - low] = white keys in [low, p)
  const whitesBefore: number[] = []
  let whiteCount = 0
  for (let p = low; p <= high; p++) {
    whitesBefore.push(whiteCount)
    if (!isBlackKey(p)) whiteCount++
  }
  // White keys among MIDI 0 … low − 1: the lane grid is anchored to MIDI 0 and shifted.
  let whitesBelowLow = 0
  for (let p = 0; p < low; p++) if (!isBlackKey(p)) whitesBelowLow++

  const laneW = (WHITES_PER_OCTAVE * whiteKeyPx) / 12
  const extent = whiteCount * whiteKeyPx
  const laneStart = (pitch: number) =>
    ((pitch * WHITES_PER_OCTAVE) / 12 - whitesBelowLow) * whiteKeyPx

  const span = (pitch: number) => ({ start: laneStart(pitch), end: laneStart(pitch) + laneW })

  return {
    low,
    high,
    extent,
    span,
    face: (pitch) => {
      if (isBlackKey(pitch)) return span(pitch)
      const start = (whitesBefore[pitch - low] ?? 0) * whiteKeyPx
      return { start, end: start + whiteKeyPx }
    },
    pitchAt: (offset) => {
      let p = Math.floor(offset / laneW + (whitesBelowLow * 12) / WHITES_PER_OCTAVE)
      // Rounding can land one lane off exactly on a boundary; settle it against the spans.
      if (offset >= laneStart(p + 1)) p++
      else if (offset < laneStart(p)) p--
      if (p < low || p > high) return null
      return offset >= laneStart(p) && offset < span(p).end ? p : null
    },
  }
}

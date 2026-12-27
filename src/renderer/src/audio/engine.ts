// The only surface the UI, editor and render code may use for sound. It must
// stay implementable by a future native backend, so no spessasynth types here.
import type { Note, TempoChange } from '../model/types'

export type SoundfontInfo = { name: string; keyRange: { low: number; high: number } }

export type PlayableNote = Pick<
  Note,
  'id' | 'pitch' | 'velocity' | 'startTick' | 'durationTicks' | 'hand'
> & { trackId: string }

export type PlaybackSource = {
  notes: readonly PlayableNote[]
  tempos: readonly TempoChange[]
  /** Playback stops here. */
  endTick: number
}

/** A whole track, or only one hand's notes in it. */
export type MuteTarget = { trackId: string; hand?: Note['hand'] }

// Function properties, not methods, so they can be passed around unbound.
export interface PlaybackEngine {
  /** Can change while playing: what already sounds keeps its old end. */
  setSource: (source: PlaybackSource) => void
  /** May be negative: the time before the piece. */
  play: (fromTick: number) => void
  pause: () => void
  seek: (tick: number) => void
  /** Fractional, and matched to what is heard. Pass the animation frame's time when drawing. */
  positionTick: (frameTimeMs?: number) => number
  readonly playing: boolean
  /** Called when playback reaches the source's end. Returns a function that stops listening. */
  onEnded: (cb: () => void) => () => void
  setMuted: (target: MuteTarget, muted: boolean) => void
  /** Waits at this tick when playback reaches it, until cleared (D24, for Practice). */
  holdAt: (tick: number | null) => void
}

export interface AudioEngine extends PlaybackEngine {
  /** Resolves once the soundfont is ready; rejects with a plain Error. */
  loadSoundfont(bytes: ArrayBuffer): Promise<SoundfontInfo>
  noteOn(pitch: number, velocity: number): void
  noteOff(pitch: number): void
  allNotesOff(): void
  readonly ready: boolean
  dispose(): void
}

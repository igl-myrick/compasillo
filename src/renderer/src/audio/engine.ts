// The only surface the UI, editor and render code may use for sound. It must
// stay implementable by a future native backend, so no spessasynth types here.
// Slice 6 adds set-project, play, pause, seek, the position clock and mute/hold.
export type SoundfontInfo = { name: string; keyRange: { low: number; high: number } }

export interface AudioEngine {
  /** Resolves once the soundfont is ready; rejects with a plain Error. */
  loadSoundfont(bytes: ArrayBuffer): Promise<SoundfontInfo>
  noteOn(pitch: number, velocity: number): void
  noteOff(pitch: number): void
  allNotesOff(): void
  readonly ready: boolean
  dispose(): void
}

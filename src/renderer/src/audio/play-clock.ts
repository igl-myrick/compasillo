// The audio clock moves in uneven steps on some systems, which would make falling notes
// jitter. This clock runs on frame time and is steered gently by the audio clock, so it
// is smooth from frame to frame and still true to what's heard.

/** The share of the measured error corrected on each frame. */
const STEER = 0.05
/** An error above this is a real jump, not jitter. */
const JUMP_S = 0.05
/** An audio clock that hasn't moved for this long has stopped (its device is gone). */
const STALL_MS = 500

export type PlayClock = {
  /** Seconds on the audio clock at a frame's time. Never goes back until reset. */
  at(frameTimeMs: number): number
  reset(): void
}

export const createPlayClock = (audioTime: () => number): PlayClock => {
  let offset: number | null = null
  let lastAudio = NaN
  let movedAtMs = 0
  let stalled = false
  let last = -Infinity
  // What the audio clock missed while it was stopped.
  let lost = 0

  return {
    at: (frameTimeMs) => {
      const now = frameTimeMs / 1000
      const audio = audioTime()
      if (audio !== lastAudio) {
        if (stalled && offset !== null) lost = now + offset - audio
        lastAudio = audio
        movedAtMs = frameTimeMs
        stalled = false
      } else if (frameTimeMs - movedAtMs >= STALL_MS) {
        stalled = true
      }
      // A clock that has just stopped looks late; wait to see which it is.
      const still = frameTimeMs - movedAtMs
      const error = audio + lost - (now + (offset ?? 0))
      if (offset === null) offset = audio - now
      else if (!stalled && still < JUMP_S * 1000) {
        offset += Math.abs(error) > JUMP_S ? error : error * STEER
      }
      last = Math.max(last, now + offset)
      return last
    },
    reset: () => {
      offset = null
      lastAudio = NaN
      stalled = false
      last = -Infinity
      lost = 0
    },
  }
}

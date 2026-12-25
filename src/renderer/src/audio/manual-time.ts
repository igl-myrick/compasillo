// A clock and timers that tests move by hand, for playback without real time passing.
export type ManualTime = {
  /** Seconds. */
  now: () => number
  setTimer: (cb: () => void, ms: number) => () => void
  /** Moves time forward, running timers when they come due. */
  advance: (seconds: number) => void
  /** While set, timers fire this many ms late at least, like a hidden window's. */
  throttleMs: number
}

export const createManualTime = (start = 100): ManualTime => {
  let now = start
  let timers: { at: number; cb: () => void }[] = []
  const time: ManualTime = {
    throttleMs: 0,
    now: () => now,
    setTimer: (cb, ms) => {
      const timer = { at: now + Math.max(ms, time.throttleMs) / 1000, cb }
      timers.push(timer)
      return () => {
        timers = timers.filter((t) => t !== timer)
      }
    },
    advance: (seconds) => {
      const end = now + seconds
      for (;;) {
        const next = timers.reduce<(typeof timers)[number] | null>(
          (a, t) => (t.at <= end && (!a || t.at < a.at) ? t : a),
          null,
        )
        if (!next) break
        timers = timers.filter((t) => t !== next)
        now = Math.max(now, next.at)
        next.cb()
      }
      now = end
    },
  }
  return time
}

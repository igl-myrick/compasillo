// Tap tempo (UI_SPEC §7.2, call): the average interval of the last 4 taps, starting
// over after 2 s without one. Each tap is one beat of the displayed unit, so the
// result is in that unit too. It is rounded to a whole number: taps are too uneven
// for decimals to mean anything, and the field can still be edited after tapping.
const KEEP_TAPS = 4
const RESET_MS = 2000

export const createTapTempo = (now: () => number): { tap(): number | null } => {
  let taps: number[] = []
  return {
    tap() {
      const t = now()
      const last = taps.at(-1)
      if (last !== undefined && t - last > RESET_MS) taps = []
      taps = [...taps, t].slice(-KEEP_TAPS)
      const first = taps[0]
      if (taps.length < 2 || first === undefined) return null
      const average = (t - first) / (taps.length - 1)
      return average > 0 ? Math.round(60_000 / average) : null
    },
  }
}

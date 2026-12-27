// Playback without any audio API: it decides which notes to send, when, and what the
// position is. Notes go to the synth only a moment ahead, because a queued note can't
// be taken back; pausing just has that short queue to silence.
import { secondsToTick, tickToSeconds } from '../model/time/tempo'
import type { MuteTarget, PlayableNote, PlaybackEngine, PlaybackSource } from './engine'
import { createPlayClock } from './play-clock'

export const LOOKAHEAD_S = 0.1
/** A hidden window's timers run about once a second, so it sends further ahead. */
export const HIDDEN_LOOKAHEAD_S = 2
export const PUMP_MS = 25

/** Time for the first notes to reach the synth before they are due. */
const START_DELAY_S = 0.02
/** Sound this far behind the picture is restarted to match it. */
const RESYNC_S = 0.2

export type TransportDeps = {
  /** The audio clock, in seconds. */
  now(): number
  /** The clock animation frames are timed by, in ms. */
  frameNow(): number
  /** How far what's heard lags behind now(), in seconds. */
  latency(): number
  /**
   * `run` counts the times playback started. Notes of one run must not affect another's,
   * since the last run's may still be queued.
   */
  noteOn(run: number, pitch: number, velocity: number, time: number): void
  noteOff(run: number, pitch: number, time: number): void
  /** Makes all of a run silent from `time` on; until then, its notes ring out. */
  muteRun(run: number, time: number): void
  /** Called as a run starts, since runs may share what muteRun silenced. */
  unmuteRun(run: number): void
  /** Returns a function that cancels it. */
  setTimer(cb: () => void, ms: number): () => void
}

export type Transport = PlaybackEngine & {
  setHidden(hidden: boolean): void
  dispose(): void
}

/** A note that was sent; `offAt` once its end was sent too. Times are in seconds. */
type Live = { pitch: number; onAt: number; offTick: number; offAt: number | null }

const muteKey = ({ trackId, hand }: MuteTarget): string =>
  hand === undefined ? trackId : `${trackId}|${String(hand)}`

export const createTransport = (deps: TransportDeps): Transport => {
  let source: PlaybackSource = { notes: [], tempos: [{ tick: 0, bpm: 120 }], endTick: 0 }
  let notes: readonly PlayableNote[] = []
  let playing = false
  /** Where it stands while not playing. */
  let restTick = 0
  let run = 0
  /** The run plays `tick` at `at` on the audio clock. */
  let anchor = { at: 0, tick: 0, seconds: 0 }
  /** The first note not sent yet. */
  let next = 0
  /** Everything due before this has been sent. */
  let sentUntil = 0
  let live: Live[] = []
  let hold: number | null = null
  let lookahead = LOOKAHEAD_S
  let lastAudio = NaN
  let cancelTimer: (() => void) | null = null
  const muted = new Set<string>()
  const endedListeners = new Set<() => void>()

  // Steering by what is heard, latency included, also smooths changes in the latency.
  const clock = createPlayClock(() => deps.now() - deps.latency())

  const timeOf = (tick: number): number =>
    anchor.at + tickToSeconds(source.tempos, tick) - anchor.seconds

  const setAnchor = (tick: number): void => {
    anchor = {
      at: deps.now() + START_DELAY_S,
      tick,
      seconds: tickToSeconds(source.tempos, tick),
    }
    clock.reset()
  }

  const isMuted = (note: PlayableNote): boolean =>
    muted.has(note.trackId) || muted.has(muteKey({ trackId: note.trackId, hand: note.hand }))

  const sendOff = (l: Live, at: number): void => {
    deps.noteOff(run, l.pitch, at)
    l.offAt = at
  }

  const sendOn = (note: PlayableNote, at: number): void => {
    if (isMuted(note)) return
    for (const l of live) if (l.offAt === null && l.pitch === note.pitch) sendOff(l, at)
    deps.noteOn(run, note.pitch, note.velocity, at)
    live.push({
      pitch: note.pitch,
      onAt: at,
      offTick: note.startTick + note.durationTicks,
      offAt: null,
    })
  }

  /**
   * Ends what sounds now, and each queued note at the moment it would start. A synth plays
   * even such a note briefly, so the run is muted from the first of them on.
   */
  const silence = (): void => {
    const now = deps.now()
    for (const l of live) {
      if (l.offAt === null || l.offAt > now) deps.noteOff(run, l.pitch, Math.max(l.onAt, now))
    }
    const firstQueued = Math.min(...live.map((l) => (l.onAt > now ? l.onAt : Infinity)))
    if (firstQueued < Infinity) deps.muteRun(run, firstQueued)
    live = []
  }

  const positionTick = (frameTimeMs = deps.frameNow()): number => {
    if (!playing) return restTick
    const elapsed = clock.at(frameTimeMs) - anchor.at
    if (elapsed <= 0) return anchor.tick
    const tick = secondsToTick(source.tempos, anchor.seconds + elapsed)
    return Math.min(tick, source.endTick, hold !== null && hold >= anchor.tick ? hold : Infinity)
  }

  /** Sends everything due before now + lookahead, ends before starts at equal times. */
  const send = (): void => {
    const now = deps.now()
    live = live.filter((l) => l.offAt === null || l.offAt > now)
    const limitTick = hold !== null && hold >= anchor.tick ? hold : Infinity
    const until = now + lookahead
    for (;;) {
      let off: Live | null = null
      for (const l of live) {
        if (l.offAt === null && l.offTick <= limitTick && (!off || l.offTick < off.offTick)) off = l
      }
      const note = notes[next]
      const on = note && note.startTick < Math.min(limitTick, source.endTick) ? note : null
      const offAt = off ? timeOf(off.offTick) : Infinity
      const onAt = on ? timeOf(on.startTick) : Infinity
      if (Math.min(offAt, onAt) > until) break
      if (off && offAt <= onAt) sendOff(off, offAt)
      else if (on) {
        sendOn(on, onAt)
        next++
      }
    }
    sentUntil = until
  }

  const firstNoteFrom = (tick: number): number => {
    let lo = 0
    let hi = notes.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if ((notes[mid]?.startTick ?? 0) < tick) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  const stop = (tick: number): void => {
    silence()
    playing = false
    restTick = tick
    cancelTimer?.()
    cancelTimer = null
  }

  const pump = (): void => {
    cancelTimer?.()
    cancelTimer = null
    if (!playing) return
    const audio = deps.now()
    const moving = audio !== lastAudio
    lastAudio = audio
    const behind = clock.at(deps.frameNow()) - (audio - deps.latency())
    const position = positionTick()
    if (position >= source.endTick) {
      stop(source.endTick)
      for (const cb of [...endedListeners]) cb()
      return
    }
    // The audio device stopped for a while and came back; the picture kept going.
    if (moving && behind > RESYNC_S) {
      begin(position)
      return
    }
    send()
    cancelTimer = deps.setTimer(pump, PUMP_MS)
  }

  const begin = (fromTick: number): void => {
    silence()
    run++
    deps.unmuteRun(run)
    playing = true
    setAnchor(fromTick)
    lastAudio = NaN
    next = firstNoteFrom(fromTick)
    for (let i = 0; i < next; i++) {
      const note = notes[i]
      // Held across the start: struck again, so a key that shows as down is heard.
      if (note && note.startTick + note.durationTicks > fromTick) sendOn(note, anchor.at)
    }
    pump()
  }

  return {
    setSource: (now) => {
      const position = positionTick()
      const retimed = now.tempos !== source.tempos
      source = now
      notes = [...now.notes].sort((a, b) => a.startTick - b.startTick)
      if (!playing) return
      if (retimed) {
        begin(position)
        return
      }
      next = firstNoteFrom(secondsToTick(source.tempos, anchor.seconds + sentUntil - anchor.at))
      pump()
    },
    play: begin,
    pause: () => {
      if (playing) stop(positionTick())
    },
    seek: (tick) => {
      if (playing) begin(tick)
      else restTick = tick
    },
    positionTick,
    get playing() {
      return playing
    },
    onEnded: (cb) => {
      endedListeners.add(cb)
      return () => {
        endedListeners.delete(cb)
      }
    },
    setMuted: (target, on) => {
      if (on) muted.add(muteKey(target))
      else muted.delete(muteKey(target))
    },
    holdAt: (tick) => {
      const waiting = playing && hold !== null && positionTick() >= hold
      const heldAt = hold
      hold = tick
      // Time went on while it waited; carry on from the held tick, notes still sounding.
      if (waiting && heldAt !== null && tick !== heldAt) {
        setAnchor(heldAt)
        pump()
      }
    },
    setHidden: (hidden) => {
      lookahead = hidden ? HIDDEN_LOOKAHEAD_S : LOOKAHEAD_S
      pump()
    },
    dispose: () => {
      if (playing) stop(restTick)
      endedListeners.clear()
    },
  }
}

import { describe, expect, it, vi } from 'vitest'
import type { TempoChange } from '../model/types'
import type { PlayableNote, PlaybackSource } from './engine'
import { createManualTime } from './manual-time'
import { createTransport, LOOKAHEAD_S } from './transport'

// At 120 BPM a quarter note (480 ticks) lasts half a second.
const T120: TempoChange[] = [{ tick: 0, bpm: 120 }]

const note = (startTick: number, over: Partial<PlayableNote> = {}): PlayableNote => ({
  id: `n${String(startTick)}`,
  pitch: 60,
  velocity: 80,
  startTick,
  durationTicks: 480,
  hand: 'right',
  trackId: 't',
  ...over,
})

type Sent = { on: boolean; run: number; pitch: number; time: number; sentAt: number }

/** The synth plays every note at least this long, however soon its end comes. */
const MIN_NOTE_S = 0.03

const setup = (source: Partial<PlaybackSource> = {}) => {
  const time = createManualTime()
  let audioOffset = 0
  let frozenAt: number | null = null
  const audioNow = (): number => frozenAt ?? time.now() - audioOffset
  const sent: Sent[] = []
  /** When each run went silent for good. */
  const mutedFrom = new Map<number, number>()
  const transport = createTransport({
    now: audioNow,
    frameNow: () => time.now() * 1000,
    latency: () => 0,
    noteOn: (run, pitch, _velocity, at) =>
      sent.push({ on: true, run, pitch, time: at, sentAt: audioNow() }),
    noteOff: (run, pitch, at) => sent.push({ on: false, run, pitch, time: at, sentAt: audioNow() }),
    muteRun: (run, at) => {
      mutedFrom.set(run, at)
    },
    unmuteRun: (run) => {
      mutedFrom.delete(run)
    },
    setTimer: time.setTimer,
  })
  const full: PlaybackSource = {
    notes: [note(0), note(480)],
    tempos: T120,
    endTick: 960,
    ...source,
  }
  transport.setSource(full)
  /** What sounds, as the synth plays it: [run, pitch, from, to], by its stable time-sorted queue. */
  const heard = (): { run: number; pitch: number; from: number; to: number }[] => {
    const queue = sent
      .map((s) => ({ ...s, at: Math.max(s.time, s.sentAt) }))
      .sort((a, b) => a.at - b.at)
    const open = new Map<string, number>()
    const out: ReturnType<typeof heard> = []
    for (const e of queue) {
      const key = `${String(e.run)}:${String(e.pitch)}`
      const from = open.get(key)
      if (from !== undefined) out.push({ run: e.run, pitch: e.pitch, from, to: e.at })
      open.delete(key)
      if (e.on) open.set(key, e.at)
    }
    for (const [key, from] of open) {
      const [run, pitch] = key.split(':').map(Number)
      out.push({ run: run ?? 0, pitch: pitch ?? 0, from, to: Infinity })
    }
    return out
      .map((h) => ({
        ...h,
        to: Math.min(Math.max(h.to, h.from + MIN_NOTE_S), mutedFrom.get(h.run) ?? Infinity),
      }))
      .filter((h) => h.to > h.from + 1e-9)
  }
  return {
    time,
    transport,
    sent,
    heard,
    full,
    freezeAudio: () => {
      frozenAt = audioNow()
    },
    thawAudio: () => {
      audioOffset = time.now() - (frozenAt ?? 0)
      frozenAt = null
    },
  }
}

describe('scheduling', () => {
  it('plays notes at their times, never sent more than the look-ahead early', () => {
    const { transport, time, heard, sent } = setup()
    transport.play(0)
    time.advance(2)
    const [a, b] = heard()
    expect((a?.to ?? 0) - (a?.from ?? 0)).toBeCloseTo(0.5)
    expect((b?.from ?? 0) - (a?.from ?? 0)).toBeCloseTo(0.5)
    expect((b?.to ?? 0) - (b?.from ?? 0)).toBeCloseTo(0.5)
    for (const s of sent) expect(s.time - s.sentAt).toBeLessThanOrEqual(LOOKAHEAD_S + 1e-9)
  })

  it('ends a note before the same key starts again', () => {
    const { transport, time, sent } = setup()
    transport.play(0)
    time.advance(2)
    expect(sent.map((s) => s.on)).toEqual([true, false, true, false])
  })

  it('follows tempo changes', () => {
    const { transport, time, heard } = setup({
      tempos: [
        { tick: 0, bpm: 120 },
        { tick: 480, bpm: 60 },
      ],
    })
    transport.play(0)
    time.advance(3)
    const second = heard()[1]
    expect((second?.to ?? 0) - (second?.from ?? 0)).toBeCloseTo(1)
  })

  it('waits through the time before the piece', () => {
    const { transport, time, heard } = setup()
    const began = time.now()
    transport.play(-960)
    expect(transport.positionTick()).toBe(-960)
    time.advance(2)
    expect((heard()[0]?.from ?? 0) - began).toBeCloseTo(1, 1)
  })

  it('restarts a note that is held at the start, for the rest of its length', () => {
    const { transport, time, heard } = setup()
    transport.play(240)
    time.advance(2)
    const first = heard()[0]
    expect((first?.to ?? 0) - (first?.from ?? 0)).toBeCloseTo(0.25)
  })
})

describe('pausing and seeking', () => {
  // Review Focus 1.
  it('pausing then playing at once leaves no stray note and cuts none short', () => {
    const { transport, time, heard } = setup({
      notes: [
        note(0, { durationTicks: 460 }),
        note(480),
        note(500, { pitch: 64, durationTicks: 20 }),
      ],
    })
    transport.play(0)
    // Late in the first note: the next ones are already queued.
    time.advance(0.46)
    const pausedAt = time.now()
    transport.pause()
    time.advance(0.005)
    transport.play(480)
    time.advance(2)
    const runs = new Set(heard().map((h) => h.run))
    expect(runs.size).toBe(2)
    const [oldRun, newRun] = [...runs]
    for (const h of heard().filter((h) => h.run === oldRun)) {
      expect(h.to).toBeLessThanOrEqual(pausedAt + 1e-9)
    }
    const fresh = heard().filter((h) => h.run === newRun)
    expect(fresh.map((h) => h.pitch)).toEqual([64, 60])
    const long = fresh.find((h) => h.pitch === 60)
    expect((long?.to ?? 0) - (long?.from ?? 0)).toBeCloseTo(0.5)
  })

  it('lets what was sounding ring out on pause: only the notes still queued are muted', () => {
    const { transport, time, heard } = setup()
    transport.play(0)
    time.advance(0.45)
    const pausedAt = time.now()
    transport.pause()
    time.advance(2)
    expect(heard()).toHaveLength(1)
    expect(heard()[0]?.to).toBeCloseTo(pausedAt, 6)
  })

  it('keeps its place while paused', () => {
    const { transport, time } = setup()
    transport.play(0)
    time.advance(0.52)
    transport.pause()
    const at = transport.positionTick()
    expect(at).toBeGreaterThan(440)
    time.advance(3)
    expect(transport.positionTick()).toBe(at)
  })

  it('seeking while playing carries on from the new place', () => {
    const { transport, time } = setup({ endTick: 9600 })
    transport.play(0)
    time.advance(0.2)
    transport.seek(4800)
    expect(transport.playing).toBe(true)
    expect(transport.positionTick()).toBe(4800)
    time.advance(0.52)
    expect(transport.positionTick()).toBeGreaterThan(5200)
  })
})

describe('a hidden window', () => {
  // Review Focus 4: its timers fire about once a second.
  it('sends every note in time', () => {
    const notes = Array.from({ length: 40 }, (_, i) => note(i * 240, { durationTicks: 200 }))
    const { transport, time, sent } = setup({ notes, endTick: 9600 })
    transport.play(0)
    time.advance(0.3)
    time.throttleMs = 1000
    transport.setHidden(true)
    time.advance(12)
    expect(sent.filter((s) => s.on)).toHaveLength(40)
    for (const s of sent) expect(s.time).toBeGreaterThanOrEqual(s.sentAt - 1e-9)
  })
})

describe('changing the music while it plays', () => {
  it('a removed note that sounds still ends', () => {
    const { transport, time, heard, full } = setup()
    transport.play(0)
    time.advance(0.1)
    transport.setSource({ ...full, notes: [] })
    time.advance(2)
    expect(heard()).toHaveLength(1)
    expect((heard()[0]?.to ?? 0) - (heard()[0]?.from ?? 0)).toBeCloseTo(0.5)
  })

  it('an added note is heard once', () => {
    const { transport, time, heard, full } = setup()
    transport.play(0)
    time.advance(0.1)
    transport.setSource({ ...full, notes: [...full.notes, note(400, { pitch: 72 })] })
    time.advance(2)
    expect(heard().filter((h) => h.pitch === 72)).toHaveLength(1)
    expect(heard().filter((h) => h.pitch === 60)).toHaveLength(2)
  })

  it('a tempo change keeps the position', () => {
    const { transport, time, full } = setup({ endTick: 9600 })
    transport.play(0)
    time.advance(0.27)
    const before = transport.positionTick()
    transport.setSource({ ...full, endTick: 9600, tempos: [{ tick: 0, bpm: 60 }] })
    expect(transport.positionTick()).toBeCloseTo(before, 0)
    time.advance(1.02)
    expect(transport.positionTick() - before).toBeCloseTo(480, -1.3)
  })
})

describe('ending, muting and holding', () => {
  it('stops at the end and says so once', () => {
    const { transport, time } = setup()
    const ended = vi.fn()
    transport.onEnded(ended)
    transport.play(0)
    time.advance(3)
    expect(transport.playing).toBe(false)
    expect(transport.positionTick()).toBe(960)
    expect(ended).toHaveBeenCalledTimes(1)
  })

  it('a muted hand is silent', () => {
    const { transport, time, heard } = setup({
      notes: [note(0, { hand: 'left' }), note(480)],
    })
    transport.setMuted({ trackId: 't', hand: 'left' }, true)
    transport.play(0)
    time.advance(2)
    expect(heard()).toHaveLength(1)
    transport.setMuted({ trackId: 't', hand: 'left' }, false)
    transport.play(0)
    time.advance(2)
    expect(heard()).toHaveLength(3)
  })

  it('waits at a hold, then carries on', () => {
    const { transport, time, heard } = setup()
    transport.holdAt(480)
    transport.play(0)
    time.advance(3)
    expect(transport.positionTick()).toBe(480)
    expect(transport.playing).toBe(true)
    expect(heard()).toHaveLength(1)
    transport.holdAt(null)
    time.advance(0.27)
    expect(transport.positionTick()).toBeGreaterThan(600)
    expect(transport.positionTick()).toBeLessThan(800)
    expect(heard()).toHaveLength(2)
  })
})

describe('an audio clock that stops and resumes', () => {
  it('brings the sound back in step with the picture', () => {
    const notes = Array.from({ length: 40 }, (_, i) => note(i * 480, { pitch: 40 + i }))
    const { transport, time, sent, freezeAudio, thawAudio } = setup({ notes, endTick: 19200 })
    transport.play(0)
    time.advance(1)
    freezeAudio()
    time.advance(3)
    const picture = transport.positionTick()
    expect(picture).toBeGreaterThan(3000)
    thawAudio()
    time.advance(1)
    // The newest note struck is the one at the picture's place (or the next, sent ahead),
    // not six notes behind it.
    const newest = (sent.filter((s) => s.on).at(-1)?.pitch ?? 0) - 40
    const atPicture = Math.floor(transport.positionTick() / 480)
    expect(newest - atPicture).toBeGreaterThanOrEqual(0)
    expect(newest - atPicture).toBeLessThanOrEqual(1)
  })
})

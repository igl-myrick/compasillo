import { describe, expect, it } from 'vitest'
import { createPlayClock } from './play-clock'

const FRAME_MS = 1000 / 60

/** Runs `frames` frames; `audioAt` gives the audio clock's reading at a real time in seconds. */
const run = (audioAt: (seconds: number) => number, frames: number): number[] => {
  let now = 0
  const clock = createPlayClock(() => audioAt(now))
  const results: number[] = []
  for (let i = 0; i < frames; i++) {
    const ms = i * FRAME_MS
    now = ms / 1000
    results.push(clock.at(ms))
  }
  return results
}

const steps = (values: number[]): number[] => values.slice(1).map((v, i) => v - (values[i] ?? 0))

describe('createPlayClock', () => {
  it('starts at the audio clock', () => {
    expect(run((s) => 5 + s, 1)[0]).toBeCloseTo(5)
  })

  it('advances evenly when the audio clock moves in 10 ms steps', () => {
    const advances = steps(run((s) => Math.floor(s * 100) / 100, 300)).slice(60)
    for (const a of advances) expect(Math.abs(a * 1000 - FRAME_MS)).toBeLessThan(1)
  })

  it('stays with an audio clock that runs slightly fast', () => {
    const results = run((s) => s * 1.001, 3600)
    const end = ((3599 * FRAME_MS) / 1000) * 1.001
    expect(Math.abs((results.at(-1) ?? 0) - end)).toBeLessThan(0.01)
  })

  it('jumps with a large jump in the audio clock', () => {
    const results = run((s) => (s < 1 ? s : s + 1), 62)
    expect(results[61]).toBeCloseTo(1 + (61 * FRAME_MS) / 1000, 2)
  })

  // Review Focus 3: a headset disconnects, or there is no output device.
  it('keeps moving when the audio clock stops, and never goes back when it resumes', () => {
    const results = run((s) => (s < 1 ? s : s < 4 ? 1 : s - 3), 600)
    const at = (seconds: number): number => results[Math.round(seconds * 60)] ?? NaN
    expect(at(4) - at(1)).toBeGreaterThan(2.4)
    expect(at(6) - at(4)).toBeGreaterThan(1.9)
    for (const a of steps(results)) expect(a).toBeGreaterThanOrEqual(0)
  })

  it('may start lower again after a reset', () => {
    let audio = 10
    const clock = createPlayClock(() => audio)
    clock.at(0)
    audio = 2
    clock.reset()
    expect(clock.at(16)).toBeCloseTo(2)
  })
})

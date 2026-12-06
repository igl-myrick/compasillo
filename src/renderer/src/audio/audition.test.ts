import { describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import { createAuditioner } from './audition'
import { createFakeEngine } from './fake-engine'

const setup = () => {
  const engine = createFakeEngine()
  let clock = 0
  const timers: Array<{ at: number; cb: () => void }> = []
  const advance = (ms: number): void => {
    const target = clock + ms
    for (;;) {
      timers.sort((a, b) => a.at - b.at)
      const next = timers[0]
      if (!next || next.at > target) break
      timers.shift()
      clock = next.at
      next.cb()
    }
    clock = target
  }
  const auditioner = createAuditioner(
    engine,
    () => clock,
    (cb, ms) => {
      const t = { at: clock + ms, cb }
      timers.push(t)
      return t
    },
  )
  return { engine, auditioner, advance }
}

const project = createProject({}, sequentialIds('t'))
const n = (pitch: number, durationTicks: number, startTick = 0) => ({
  pitch,
  velocity: 80,
  durationTicks,
  startTick,
})

describe('createAuditioner', () => {
  it('plays a quarter note at 120 BPM for 500 ms', () => {
    const { engine, auditioner, advance } = setup()
    auditioner.play([n(60, 480)], project)
    expect(engine.events).toEqual([['on', 60, 80]])
    advance(499)
    expect(engine.events).toHaveLength(1)
    advance(1)
    expect(engine.events).toEqual([
      ['on', 60, 80],
      ['off', 60],
    ])
  })

  it('caps a whole note at 1000 ms', () => {
    const { engine, auditioner, advance } = setup()
    auditioner.play([n(60, 1920)], project)
    advance(999)
    expect(engine.events).toHaveLength(1)
    advance(1)
    expect(engine.events[1]).toEqual(['off', 60])
  })

  it('sounds only the lowest 8 pitches of 10 notes', () => {
    const { engine, auditioner } = setup()
    const notes = Array.from({ length: 10 }, (_, i) => n(80 - i, 480))
    auditioner.play(notes, project)
    expect(engine.events.map((e) => e[1])).toEqual([71, 72, 73, 74, 75, 76, 77, 78])
    expect(engine.events.every((e) => e[0] === 'on')).toBe(true)
  })

  it('stops the previous audition before a new one starts', () => {
    const { engine, auditioner, advance } = setup()
    auditioner.play([n(60, 480)], project)
    advance(100)
    auditioner.play([n(64, 480)], project)
    expect(engine.events).toEqual([
      ['on', 60, 80],
      ['off', 60],
      ['on', 64, 80],
    ])
    advance(1000)
    // The stale timer of the first audition must not fire a second off.
    expect(engine.events.filter((e) => e[0] === 'off' && e[1] === 60)).toHaveLength(1)
    expect(engine.events.at(-1)).toEqual(['off', 64])
  })

  it('does nothing when the engine is not ready', () => {
    const { engine, auditioner, advance } = setup()
    engine.ready = false
    auditioner.play([n(60, 480)], project)
    advance(2000)
    expect(engine.events).toEqual([])
  })
})

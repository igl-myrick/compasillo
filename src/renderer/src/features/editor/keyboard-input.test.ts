import { describe, expect, it } from 'vitest'
import type { NoteInput } from '../../audio/note-input'
import { createKeyboardInput } from './keyboard-input'

const record = (input: NoteInput): string[] => {
  const events: string[] = []
  input.subscribe({
    noteOn: (pitch, velocity) => events.push(`on ${String(pitch)} ${String(velocity)}`),
    noteOff: (pitch) => events.push(`off ${String(pitch)}`),
  })
  return events
}

describe('keyboard input', () => {
  it('holds one key at a time, letting go of the last one first', () => {
    const keys = createKeyboardInput()
    const events = record(keys)
    keys.hold(60)
    keys.hold(62)
    expect(keys.held()).toBe(62)
    keys.hold(null)
    expect(keys.held()).toBeNull()
    expect(events).toEqual(['on 60 80', 'off 60', 'on 62 80', 'off 62'])
  })

  it('doesn’t strike a key again while it stays held', () => {
    const keys = createKeyboardInput()
    const events = record(keys)
    keys.hold(60)
    keys.hold(60)
    expect(events).toEqual(['on 60 80'])
  })

  it('stops telling a listener that left', () => {
    const keys = createKeyboardInput()
    const events: number[] = []
    const off = keys.subscribe({ noteOn: (p) => events.push(p), noteOff: () => undefined })
    off()
    keys.hold(60)
    expect(events).toEqual([])
  })
})

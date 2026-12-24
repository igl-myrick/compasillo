import { describe, expect, it } from 'vitest'
import { createCloseGuard } from './close-guard'

const closeEvent = () => {
  const event = {
    prevented: false,
    preventDefault() {
      event.prevented = true
    },
  }
  return event
}

const setup = (dirty: boolean) => {
  let asked = 0
  const guard = createCloseGuard({
    isDirty: () => dirty,
    ask: () => {
      asked += 1
    },
  })
  return { guard, asked: () => asked }
}

describe('createCloseGuard', () => {
  it('lets a clean window close without asking', () => {
    const { guard, asked } = setup(false)
    const event = closeEvent()
    guard.onClose(event)
    expect(event.prevented).toBe(false)
    expect(asked()).toBe(0)
  })

  it('holds an unsaved window and asks once, even for two closes', () => {
    const { guard, asked } = setup(true)
    const first = closeEvent()
    const second = closeEvent()
    guard.onClose(first)
    guard.onClose(second)
    expect(first.prevented).toBe(true)
    expect(second.prevented).toBe(true)
    expect(asked()).toBe(1)
  })

  it('lets the next close through once confirmed', () => {
    const { guard } = setup(true)
    guard.onClose(closeEvent())
    guard.confirmed()
    const event = closeEvent()
    guard.onClose(event)
    expect(event.prevented).toBe(false)
  })

  it('asks again once the prompt was answered without closing', () => {
    const { guard, asked } = setup(true)
    guard.onClose(closeEvent())
    guard.settled()
    guard.onClose(closeEvent())
    expect(asked()).toBe(2)
  })
})

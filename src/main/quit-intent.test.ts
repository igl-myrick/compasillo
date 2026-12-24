import { describe, expect, it } from 'vitest'
import { createQuitIntent } from './quit-intent'

describe('createQuitIntent', () => {
  it('stays on through Save and through Don’t Save', () => {
    const saved = createQuitIntent()
    expect(saved.active()).toBe(false)
    saved.requested()
    saved.answered('save')
    saved.saveFinished(true)
    expect(saved.active()).toBe(true)

    const discarded = createQuitIntent()
    discarded.requested()
    discarded.answered('discard')
    expect(discarded.active()).toBe(true)
  })

  it('is dropped when the prompt is canceled', () => {
    const quit = createQuitIntent()
    quit.requested()
    quit.answered('cancel')
    expect(quit.active()).toBe(false)
  })

  it('is dropped when the save the prompt led to is canceled or fails', () => {
    const quit = createQuitIntent()
    quit.requested()
    quit.answered('save')
    quit.saveFinished(false)
    expect(quit.active()).toBe(false)
  })

  it('survives a save that was already open when the user quit', () => {
    const quit = createQuitIntent()
    quit.requested()
    quit.saveFinished(false)
    expect(quit.active()).toBe(true)
  })
})

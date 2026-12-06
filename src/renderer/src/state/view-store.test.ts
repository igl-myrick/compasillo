import { beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import { useViewStore } from './view-store'

const view = () => useViewStore.getState()

describe('new-note length', () => {
  beforeEach(() => {
    view().setGrid('eighth')
  })

  it('is one grid value to start', () => {
    expect(view().newNoteLength()).toBe(240)
  })

  it('takes the length that was set', () => {
    view().setNewNoteTicks(480)
    expect(view().newNoteLength()).toBe(480)
  })

  it('resets to the grid value a grid pick chooses', () => {
    view().setNewNoteTicks(480)
    view().setGrid('quarter')
    expect(view().newNoteTicks).toBeNull()
    expect(view().newNoteLength()).toBe(480)
  })

  it('resets when the same grid value is picked again', () => {
    view().setNewNoteTicks(720)
    view().setGrid('eighth')
    expect(view().newNoteLength()).toBe(240)
  })

  it('resets when another arrangement opens', () => {
    view().setNewNoteTicks(720)
    view().resetForProject(createProject({}, sequentialIds('v')))
    expect(view().newNoteLength()).toBe(240)
  })
})

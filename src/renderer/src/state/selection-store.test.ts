import { beforeEach, describe, expect, it } from 'vitest'
import { shownInsertion, useSelectionStore } from './selection-store'

const store = () => useSelectionStore.getState()
const SPOT = { tick: 960, pitch: 60 }

describe('the insertion point and the selection', () => {
  beforeEach(() => {
    store().clear()
    store().setInsertion(SPOT)
  })

  it('shows with nothing selected', () => {
    expect(shownInsertion(store())).toEqual(SPOT)
  })

  it('hides while the app itself has notes selected, and comes back', () => {
    store().setSelection(['a'])
    expect(shownInsertion(store())).toBeNull()
    store().setSelection([])
    expect(shownInsertion(store())).toEqual(SPOT)
  })

  it('is forgotten when the user picks notes', () => {
    store().pickNotes(['a'])
    expect(store().selection).toEqual(['a'])
    store().setSelection([])
    expect(shownInsertion(store())).toBeNull()
  })
})

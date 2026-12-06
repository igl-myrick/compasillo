import { describe, expect, it } from 'vitest'
import { lengthForCommand, lengthGrid } from './length-choice'

describe('lengthForCommand', () => {
  it('sets the value a digit names', () => {
    expect(lengthForCommand('length.quarter', 240)).toBe(480)
    expect(lengthForCommand('length.whole', 240)).toBe(1920)
    expect(lengthForCommand('length.64th', 480)).toBe(30)
  })

  it('keeps triplet on when the new value has one', () => {
    expect(lengthForCommand('length.eighth', 320)).toBe(160)
    expect(lengthForCommand('length.whole', 320)).toBe(1920)
  })

  it('treats a length that is no grid value as plain', () => {
    expect(lengthForCommand('length.quarter', 720)).toBe(480)
  })

  it('toggles triplet', () => {
    expect(lengthForCommand('length.triplet', 480)).toBe(320)
    expect(lengthForCommand('length.triplet', 320)).toBe(480)
  })

  it('leaves a whole note or an odd length alone on Triplet', () => {
    expect(lengthForCommand('length.triplet', 1920)).toBe(1920)
    expect(lengthForCommand('length.triplet', 720)).toBe(720)
  })

  it('ignores other commands', () => {
    expect(lengthForCommand('grid.quarter', 240)).toBe(240)
  })
})

describe('lengthGrid', () => {
  it('names the grid value a length matches, or null', () => {
    expect(lengthGrid(480)).toBe('quarter')
    expect(lengthGrid(320)).toBe('quarter-triplet')
    expect(lengthGrid(720)).toBeNull()
  })
})

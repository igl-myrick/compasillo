import { describe, expect, it } from 'vitest'
import { gridForCommand, gridLabel } from './grid-choice'

describe('gridForCommand', () => {
  it('toggles triplet', () => {
    expect(gridForCommand('grid.triplet', 'eighth')).toBe('eighth-triplet')
    expect(gridForCommand('grid.triplet', 'eighth-triplet')).toBe('eighth')
  })

  it('keeps triplet on when the new value has one', () => {
    expect(gridForCommand('grid.quarter', 'eighth-triplet')).toBe('quarter-triplet')
    expect(gridForCommand('grid.16th', 'quarter')).toBe('16th')
    expect(gridForCommand('grid.64th', 'half-triplet')).toBe('64th-triplet')
  })

  it('whole has no triplet', () => {
    expect(gridForCommand('grid.whole', 'eighth-triplet')).toBe('whole')
    expect(gridForCommand('grid.triplet', 'whole')).toBe('whole')
  })

  it('leaves the grid alone for other commands', () => {
    expect(gridForCommand('grid.snap', 'eighth')).toBe('eighth')
  })
})

describe('gridLabel', () => {
  it('names the value and picks its glyph', () => {
    expect(gridLabel('16th-triplet')).toEqual({
      glyph: 'sixteenth',
      triplet: true,
      name: 'Sixteenth triplet',
    })
    expect(gridLabel('eighth')).toEqual({ glyph: 'eighth', triplet: false, name: 'Eighth' })
    expect(gridLabel('64th').name).toBe('64th')
    expect(gridLabel('32nd-triplet').name).toBe('32nd triplet')
    expect(gridLabel('whole').glyph).toBe('whole')
  })
})

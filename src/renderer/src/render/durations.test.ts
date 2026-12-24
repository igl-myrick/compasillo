import { describe, expect, it } from 'vitest'
import { describeLength, describeSelectionLength } from './durations'

const M = 1920 // 4/4

describe('describeLength', () => {
  it.each([
    [1920, 'whole'],
    [960, 'half'],
    [480, 'quarter'],
    [240, 'eighth'],
    [120, 'sixteenth'],
    [60, '32nd'],
    [30, '64th'],
    [640, 'half triplet'],
    [320, 'quarter triplet'],
    [160, 'eighth triplet'],
    [20, '64th triplet'],
    [1440, 'dotted half'],
    [720, 'dotted quarter'],
    [360, 'dotted eighth'],
    [180, 'dotted sixteenth'],
  ])('%i ticks is %s', (ticks, words) => {
    expect(describeLength(ticks, 3840 + 1)).toBe(words)
  })

  it("a note exactly one measure long is '1 measure', even in a short measure", () => {
    expect(describeLength(960, 960)).toBe('1 measure')
  })

  it('sums at most two values, larger first, else approximates', () => {
    expect(describeLength(600, M)).toBe('quarter + sixteenth')
    expect(describeLength(840, M)).toBe('~ half')
  })

  it('counts whole measures, then describes the remainder', () => {
    expect(describeLength(2160, M)).toBe('1 measure + eighth')
    expect(describeLength(3840, M)).toBe('2 measures')
    expect(describeLength(1920, M)).toBe('1 measure')
    expect(describeLength(1920 + 720, M)).toBe('1 measure + dotted quarter')
  })

  it('shows the nearest single value with ~ when nothing matches', () => {
    expect(describeLength(250, M)).toBe('~ eighth')
    expect(describeLength(5, M)).toBe('~ 64th triplet')
  })

  it('breaks a tie toward the longer value', () => {
    // 25 is exactly between 20 and 30, and no sum reaches it.
    expect(describeLength(25, M)).toBe('~ 64th')
  })
})

describe('describeSelectionLength', () => {
  it('describes a shared length', () => {
    expect(describeSelectionLength([480, 480], M)).toBe('quarter')
  })
  it('says mixed when lengths differ', () => {
    expect(describeSelectionLength([240, 480], M)).toBe('mixed')
  })
})

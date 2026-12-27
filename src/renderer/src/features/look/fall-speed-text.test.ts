import { describe, expect, it } from 'vitest'
import { fallSpeedText } from './fall-speed-text'

describe('fallSpeedText', () => {
  it('says how long notes take to fall', () => {
    expect(fallSpeedText(3)).toBe('Notes take 3 s to fall')
    expect(fallSpeedText(2.5)).toBe('Notes take 2.5 s to fall')
  })
})

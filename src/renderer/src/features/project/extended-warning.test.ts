import { describe, expect, it } from 'vitest'
import { showsExtendedWarning } from './extended-warning'

describe('showsExtendedWarning', () => {
  it('warns for 128 keys unless the soundfont is known to cover them all', () => {
    expect(showsExtendedWarning(128, null)).toBe(true)
    expect(showsExtendedWarning(128, { low: 20, high: 109 })).toBe(true)
    expect(showsExtendedWarning(128, { low: 0, high: 127 })).toBe(false)
  })

  it('never warns for the smaller keyboards', () => {
    expect(showsExtendedWarning(88, null)).toBe(false)
    expect(showsExtendedWarning(61, { low: 40, high: 60 })).toBe(false)
  })
})

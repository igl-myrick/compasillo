import { describe, expect, it } from 'vitest'
import { displayTonic } from '../../model/keys'
import { keyButtons } from './key-buttons'

describe('keyButtons', () => {
  it('offers the 13 keys of the mode', () => {
    const buttons = keyButtons('major', { tonic: 'C', mode: 'major' })
    expect(buttons).toHaveLength(13)
    expect(buttons.some((b) => b.extra)).toBe(false)
    expect(buttons[0]).toEqual({ tonic: 'C', signature: 0, extra: false })
  })

  it('keeps a 7-sharp or 7-flat key as a 14th button', () => {
    const buttons = keyButtons('major', { tonic: 'C#', mode: 'major' })
    expect(buttons).toHaveLength(14)
    const last = buttons.at(-1)
    expect(last?.extra).toBe(true)
    expect(displayTonic(last?.tonic ?? '')).toBe('C♯')
    expect(last?.signature).toBe(7)
  })

  it('relabels the extra button as the relative key in the other mode', () => {
    expect(keyButtons('minor', { tonic: 'C#', mode: 'major' }).at(-1)).toEqual({
      tonic: 'A#',
      signature: 7,
      extra: true,
    })
    expect(keyButtons('major', { tonic: 'Ab', mode: 'minor' }).at(-1)).toEqual({
      tonic: 'Cb',
      signature: -7,
      extra: true,
    })
  })

  it('starts minor on A', () => {
    expect(keyButtons('minor', null)[0]?.tonic).toBe('A')
    expect(keyButtons('minor', null)).toHaveLength(13)
  })
})

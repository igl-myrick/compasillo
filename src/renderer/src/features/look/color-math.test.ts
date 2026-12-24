import { describe, expect, it } from 'vitest'
import { HEX_COLOR } from '@shared/constants'
import { COLOR_TOKENS } from '../../render/tokens'
import { hexToHsv, hsvToHex, normalizeHex } from './color-math'
import { COLOR_PRESETS } from './presets'

describe('hexToHsv and hsvToHex', () => {
  it('round-trips every preset and default hand color', () => {
    for (const hex of [...COLOR_PRESETS, '#45d3c4', '#f4a259', '#7a849f', '#000000', '#ffffff']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex)
    }
  })

  it('reads the primaries', () => {
    expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 })
    expect(hexToHsv('#00ff00')).toEqual({ h: 120, s: 1, v: 1 })
    expect(hexToHsv('#0000ff')).toEqual({ h: 240, s: 1, v: 1 })
  })

  it('treats the end of the hue strip as red again', () => {
    expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe('#ff0000')
  })
})

describe('normalizeHex', () => {
  it('accepts short and long forms, with or without #, in any case', () => {
    expect(normalizeHex('ABC')).toBe('#aabbcc')
    expect(normalizeHex('#abc')).toBe('#aabbcc')
    expect(normalizeHex(' #45D3C4 ')).toBe('#45d3c4')
  })

  it('refuses anything else', () => {
    for (const text of ['#12345', '', '#', 'red', '#gggggg', '##abc']) {
      expect(normalizeHex(text)).toBeNull()
    }
  })
})

describe('COLOR_PRESETS', () => {
  it('has 18 different colors the project accepts, none of them the conflict red', () => {
    expect(new Set(COLOR_PRESETS).size).toBe(18)
    expect(COLOR_PRESETS.every((c) => HEX_COLOR.test(c))).toBe(true)
    expect(COLOR_PRESETS).not.toContain(COLOR_TOKENS.danger)
  })
})

import { describe, expect, it } from 'vitest'
import { readKeyRange } from './key-range'
import {
  chunkBody,
  instrument,
  keys,
  sample,
  soundfont,
  type Instrument,
  type Zone,
} from './testing/build-soundfont'

describe('readKeyRange', () => {
  it('spans the lowest and highest key of the piano preset’s sample zones', () => {
    const sf = soundfont(
      [{ program: 0, bank: 0, zones: [[instrument(0)]] }],
      [
        {
          zones: [
            [keys(21, 40), sample(0)],
            [keys(41, 108), sample(1)],
          ],
        },
      ],
    )
    expect(readKeyRange(sf)).toEqual({ low: 21, high: 108 })
  })

  it('treats a zone without a range as covering every key', () => {
    const sf = soundfont(
      [{ program: 0, bank: 0, zones: [[instrument(0)]] }],
      [{ zones: [[sample(0)]] }],
    )
    expect(readKeyRange(sf)).toEqual({ low: 0, high: 127 })
  })

  it('narrows instrument zones by the preset zone and the global zones', () => {
    const sf = soundfont(
      [{ program: 0, bank: 0, zones: [[keys(30, 90)], [instrument(0)]] }],
      [{ zones: [[keys(10, 100)], [sample(0)], [keys(95, 120), sample(1)]] }],
    )
    // Instrument global 10–100 and 95–120, each within the preset's global 30–90.
    expect(readKeyRange(sf)).toEqual({ low: 30, high: 90 })
  })

  it('reads bank 0 program 0 rather than the first preset', () => {
    const sf = soundfont(
      [
        { program: 5, bank: 0, zones: [[instrument(1)]] },
        { program: 0, bank: 0, zones: [[instrument(0)]] },
      ],
      [{ zones: [[keys(21, 108), sample(0)]] }, { zones: [[keys(0, 10), sample(1)]] }],
    )
    expect(readKeyRange(sf)).toEqual({ low: 21, high: 108 })
  })

  it('rejects bag indices that run backwards instead of looping over them', () => {
    const sf = soundfont(
      [{ program: 0, bank: 0, zones: [[instrument(0)]] }],
      [
        {
          zones: Array.from({ length: 30_000 }, (_, i): Zone => [
            keys(i % 128, i % 128),
            sample(0),
          ]),
        },
      ],
    )
    // Alternate 0 / 65535 in the instrument bags: each read zone would span every
    // generator index, about 2·10⁹ steps in all, if trusted.
    const ibag = chunkBody(sf, 'ibag')
    for (let bag = 0; bag < ibag.byteLength / 4; bag++) {
      ibag.setUint16(bag * 4, bag % 2 === 0 ? 0 : 65535, true)
    }
    const started = performance.now()
    expect(readKeyRange(sf)).toBeNull()
    expect(performance.now() - started).toBeLessThan(100)
  })

  it('rejects distinct instruments that share one overlapping bag range', () => {
    // 20 000 instruments; the preset plays every even one. Rewriting the instrument
    // headers to alternate 0 / 30 000 gives each even instrument all 30 000 zones of
    // instrument 0: about 10 000 × 30 000 steps, if the overlap were trusted.
    const zones = 30_000
    const instruments = 20_000
    const sf = soundfont(
      [
        {
          program: 0,
          bank: 0,
          zones: Array.from({ length: instruments / 2 }, (_, i): Zone => [instrument(i * 2)]),
        },
      ],
      [
        { zones: Array.from({ length: zones }, (): Zone => [keys(21, 108), sample(0)]) },
        ...Array.from({ length: instruments - 1 }, (): Instrument => ({ zones: [] })),
      ],
    )
    const inst = chunkBody(sf, 'inst')
    for (let i = 0; i <= instruments; i++)
      inst.setUint16(i * 22 + 20, i % 2 === 0 ? 0 : zones, true)
    const started = performance.now()
    expect(readKeyRange(sf)).toBeNull()
    expect(performance.now() - started).toBeLessThan(100)
  })

  it('reads an instrument once however many preset zones share it', () => {
    // Velocity layers point many preset zones at one instrument. Walking its 30 000
    // zones for each of 30 000 preset zones would take many seconds.
    const many = 30_000
    const sf = soundfont(
      [{ program: 0, bank: 0, zones: Array.from({ length: many }, (): Zone => [instrument(0)]) }],
      [
        {
          zones: Array.from({ length: many }, (_, i): Zone => [
            keys(21 + (i % 88), 21 + (i % 88)),
            sample(0),
          ]),
        },
      ],
    )
    const started = performance.now()
    expect(readKeyRange(sf)).toEqual({ low: 21, high: 108 })
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('returns null for data that is not a soundfont', () => {
    expect(readKeyRange(new Uint8Array([1, 2, 3]).buffer)).toBeNull()
    expect(readKeyRange(new TextEncoder().encode('RIFF\0\0\0\0WAVE').buffer)).toBeNull()
  })
})

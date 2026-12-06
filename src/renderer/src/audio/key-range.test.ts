import { describe, expect, it } from 'vitest'
import { readKeyRange } from './key-range'

// A tiny soundfont built in memory: only the RIFF layout and the preset data matter.
type Gen = [oper: number, lo: number, hi: number]
type Zone = Gen[]
type Preset = { program: number; bank: number; zones: Zone[] }
type Instrument = { zones: Zone[] }

const KEY_RANGE = 43
const INSTRUMENT = 41
const SAMPLE = 53
const keys = (lo: number, hi: number): Gen => [KEY_RANGE, lo, hi]
const instrument = (i: number): Gen => [INSTRUMENT, i & 0xff, i >> 8]
const sample = (i: number): Gen => [SAMPLE, i & 0xff, i >> 8]

const bytesOf = (size: number, fill: (v: DataView) => void): Uint8Array => {
  const out = new Uint8Array(size)
  fill(new DataView(out.buffer))
  return out
}

const chunk = (id: string, body: Uint8Array): Uint8Array => {
  const pad = body.length % 2
  return bytesOf(8 + body.length + pad, (v) => {
    for (let i = 0; i < 4; i++) v.setUint8(i, id.charCodeAt(i))
    v.setUint32(4, body.length, true)
    new Uint8Array(v.buffer).set(body, 8)
  })
}
const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
const list = (type: string, ...chunks: Uint8Array[]): Uint8Array =>
  chunk('LIST', concat(new TextEncoder().encode(type), ...chunks))

/** Header records (with a terminator), bags and generators for a list of zone sets. */
const zoneChunks = (
  owners: Zone[][],
): { bagIndex: number[]; bags: Uint8Array; gens: Uint8Array } => {
  const bagIndex: number[] = []
  const bagGen: number[] = []
  const gens: Gen[] = []
  for (const zones of owners) {
    bagIndex.push(bagGen.length)
    for (const zone of zones) {
      bagGen.push(gens.length)
      gens.push(...zone)
    }
  }
  bagIndex.push(bagGen.length)
  bagGen.push(gens.length)
  gens.push([0, 0, 0])
  return {
    bagIndex,
    bags: bytesOf(bagGen.length * 4, (v) => {
      bagGen.forEach((g, i) => {
        v.setUint16(i * 4, g, true)
      })
    }),
    gens: bytesOf(gens.length * 4, (v) => {
      gens.forEach(([oper, lo, hi], i) => {
        v.setUint16(i * 4, oper, true)
        v.setUint8(i * 4 + 2, lo)
        v.setUint8(i * 4 + 3, hi)
      })
    }),
  }
}

const soundfont = (presets: Preset[], instruments: Instrument[]): ArrayBuffer => {
  const p = zoneChunks(presets.map((x) => x.zones))
  const i = zoneChunks(instruments.map((x) => x.zones))
  const phdr = bytesOf((presets.length + 1) * 38, (v) => {
    p.bagIndex.forEach((bag, n) => {
      v.setUint16(n * 38 + 20, presets[n]?.program ?? 0, true)
      v.setUint16(n * 38 + 22, presets[n]?.bank ?? 0, true)
      v.setUint16(n * 38 + 24, bag, true)
    })
  })
  const inst = bytesOf((instruments.length + 1) * 22, (v) => {
    i.bagIndex.forEach((bag, n) => {
      v.setUint16(n * 22 + 20, bag, true)
    })
  })
  const body = concat(
    new TextEncoder().encode('sfbk'),
    list('INFO', chunk('ifil', new Uint8Array(4))),
    // Odd-sized sample data checks the padding rule.
    list('sdta', chunk('smpl', new Uint8Array(5))),
    list(
      'pdta',
      chunk('phdr', phdr),
      chunk('pbag', p.bags),
      chunk('pmod', new Uint8Array(10)),
      chunk('pgen', p.gens),
      chunk('inst', inst),
      chunk('ibag', i.bags),
      chunk('imod', new Uint8Array(10)),
      chunk('igen', i.gens),
      chunk('shdr', new Uint8Array(46)),
    ),
  )
  return chunk('RIFF', body).slice().buffer
}

/** A view of a sub-chunk's body inside a built file, for corrupting it in place. */
const chunkBody = (file: ArrayBuffer, id: string): DataView => {
  const bytes = new Uint8Array(file)
  const at = new TextDecoder('latin1').decode(bytes).indexOf(id)
  if (at < 0) throw new Error(`No ${id} chunk`)
  const size = new DataView(file).getUint32(at + 4, true)
  return new DataView(file, at + 8, size)
}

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

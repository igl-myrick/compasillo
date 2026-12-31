// A tiny soundfont built in memory: only the RIFF layout and the preset data matter.
type Gen = [oper: number, lo: number, hi: number]
export type Zone = Gen[]
type Preset = { program: number; bank: number; zones: Zone[] }
export type Instrument = { zones: Zone[] }

const KEY_RANGE = 43
const INSTRUMENT = 41
const SAMPLE = 53
export const keys = (lo: number, hi: number): Gen => [KEY_RANGE, lo, hi]
export const instrument = (i: number): Gen => [INSTRUMENT, i & 0xff, i >> 8]
export const sample = (i: number): Gen => [SAMPLE, i & 0xff, i >> 8]

export const bytesOf = (size: number, fill: (v: DataView) => void): Uint8Array => {
  const out = new Uint8Array(size)
  fill(new DataView(out.buffer))
  return out
}

export const chunk = (id: string, body: Uint8Array): Uint8Array => {
  const pad = body.length % 2
  return bytesOf(8 + body.length + pad, (v) => {
    for (let i = 0; i < 4; i++) v.setUint8(i, id.charCodeAt(i))
    v.setUint32(4, body.length, true)
    new Uint8Array(v.buffer).set(body, 8)
  })
}
export const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
export const list = (type: string, ...chunks: Uint8Array[]): Uint8Array =>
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

export type SampleHeader = { start: number; end: number; loopEnd?: number; compressed?: boolean }

/** What a test may replace, to build a broken or hostile file. */
export type Parts = {
  smpl?: Uint8Array
  samples?: SampleHeader[]
  /** Chunks for the INFO list, after `ifil`. */
  info?: Uint8Array[]
  imod?: Uint8Array
  ibag?: Uint8Array
  igen?: Uint8Array
  /** Chunks between INFO and the sample data. */
  beforeSamples?: Uint8Array[]
  form?: string
}

const sampleHeaders = (samples: SampleHeader[]): Uint8Array =>
  bytesOf((samples.length + 1) * 46, (v) => {
    samples.forEach((s, i) => {
      const at = i * 46
      v.setUint32(at + 20, s.start, true)
      v.setUint32(at + 24, s.end, true)
      v.setUint32(at + 28, s.compressed ? 0 : s.start, true)
      v.setUint32(at + 32, s.loopEnd ?? (s.compressed ? 0 : s.end), true)
      v.setUint32(at + 36, 44100, true)
      v.setUint8(at + 40, 60)
      v.setUint16(at + 44, s.compressed ? 0x11 : 1, true)
    })
  })

export const soundfont = (
  presets: Preset[],
  instruments: Instrument[],
  parts: Parts = {},
): ArrayBuffer => {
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
    new TextEncoder().encode(parts.form ?? 'sfbk'),
    list('INFO', chunk('ifil', new Uint8Array([2, 0, 1, 0])), ...(parts.info ?? [])),
    ...(parts.beforeSamples ?? []),
    // Odd-sized sample data checks the padding rule.
    list('sdta', chunk('smpl', parts.smpl ?? new Uint8Array(5))),
    list(
      'pdta',
      chunk('phdr', phdr),
      chunk('pbag', p.bags),
      chunk('pmod', new Uint8Array(10)),
      chunk('pgen', p.gens),
      chunk('inst', inst),
      chunk('ibag', parts.ibag ?? i.bags),
      chunk('imod', parts.imod ?? new Uint8Array(10)),
      chunk('igen', parts.igen ?? i.gens),
      chunk('shdr', sampleHeaders(parts.samples ?? [])),
    ),
  )
  return chunk('RIFF', body).slice().buffer
}

/** A view of a sub-chunk's body inside a built file, for corrupting it in place. */
export const chunkBody = (file: ArrayBuffer, id: string): DataView => {
  const bytes = new Uint8Array(file)
  const at = new TextDecoder('latin1').decode(bytes).indexOf(id)
  if (at < 0) throw new Error(`No ${id} chunk`)
  const size = new DataView(file).getUint32(at + 4, true)
  return new DataView(file, at + 8, size)
}

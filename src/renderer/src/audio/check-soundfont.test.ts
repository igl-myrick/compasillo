import { describe, expect, it } from 'vitest'
import { checkSoundfont } from './check-soundfont'
import {
  bytesOf,
  chunk,
  chunkBody,
  concat,
  instrument,
  keys,
  list,
  sample,
  soundfont,
  type Parts,
  type Zone,
} from './testing/build-soundfont'

const PIANO = [{ program: 0, bank: 0, zones: [[instrument(0)]] }]
const ONE_ZONE = [{ zones: [[keys(21, 108), sample(0)]] }]
const build = (parts: Parts = {}): ArrayBuffer =>
  soundfont(PIANO, ONE_ZONE, {
    smpl: new Uint8Array(200),
    samples: [{ start: 0, end: 100 }],
    ...parts,
  })
const words = (values: number[]): Uint8Array =>
  bytesOf(values.length * 2, (v) => {
    values.forEach((n, i) => {
      v.setUint16(i * 2, n, true)
    })
  })

/** An Ogg Vorbis stream with real page structure: a header, then packets of one byte. */
const ogg = (packets: number, { blockExponent = 11, channels = 1, first = 'vorbis' } = {}) => {
  const page = (segments: number[], body: Uint8Array): Uint8Array =>
    concat(
      new TextEncoder().encode('OggS'),
      new Uint8Array(22),
      new Uint8Array([segments.length, ...segments]),
      body,
    )
  const id = new Uint8Array(30)
  id[0] = 1
  id.set(new TextEncoder().encode(first), 1)
  id[11] = channels
  id[28] = (blockExponent << 4) | 8
  const pages = [page([30], id)]
  for (let left = packets; left > 0; left -= 255) {
    const n = Math.min(255, left)
    pages.push(page(Array<number>(n).fill(1), new Uint8Array(n)))
  }
  return concat(...pages)
}
const compressed = (data: Uint8Array, loopEnd = 0): ArrayBuffer =>
  build({ smpl: data, samples: [{ start: 0, end: data.length, compressed: true, loopEnd }] })

describe('checkSoundfont', () => {
  it('accepts a sound file, plain or compressed', () => {
    expect(checkSoundfont(build())).toBeNull()
    expect(checkSoundfont(compressed(ogg(500)))).toBeNull()
  })

  it('refuses what is not a SoundFont 2 or 3 file', () => {
    expect(checkSoundfont(new ArrayBuffer(0))).not.toBeNull()
    expect(checkSoundfont(new TextEncoder().encode('RIFF').buffer)).not.toBeNull()
    for (const form of ['DLS ', 'sfpk', 'sfen', 'SFBK', 'WAVE']) {
      expect(checkSoundfont(build({ form })), form).not.toBeNull()
    }
  })

  it('refuses tables other than the ones it checked', () => {
    // The library reads the lists in a fixed order; a decoy must not be checked instead.
    expect(checkSoundfont(build({ beforeSamples: [list('pdta')] }))).not.toBeNull()
    // `xdta` widens the indexes the check relies on.
    expect(checkSoundfont(build({ info: [list('xdta')] }))).not.toBeNull()
  })

  describe('memory', () => {
    it('refuses many samples that each copy the same audio', () => {
      const smpl = new Uint8Array(1 << 20)
      const samples = Array.from({ length: 1000 }, () => ({ start: 0, end: 1 << 19 }))
      expect(checkSoundfont(build({ smpl, samples }))).toMatch(/audio/)
    })

    it('allows samples that share audio within reason', () => {
      const smpl = new Uint8Array(1 << 20)
      const samples = Array.from({ length: 50 }, () => ({ start: 0, end: 1 << 19 }))
      expect(checkSoundfont(build({ smpl, samples }))).toBeNull()
    })

    it('a sample that reaches past the end counts only what is there', () => {
      expect(checkSoundfont(build({ samples: [{ start: 0, end: 0xffffffff }] }))).toBeNull()
    })

    it('refuses compressed audio that unpacks into far too much', () => {
      expect(checkSoundfont(compressed(ogg(51_000)))).toMatch(/long/)
      expect(checkSoundfont(compressed(ogg(12_000, { blockExponent: 13 })))).toMatch(/long/)
    })

    it('refuses a key that unpacks too much at once, but not the same spread over keys', () => {
      // 60 MB each.
      const data = ogg(15_000)
      const samples = Array.from({ length: 20 }, () => ({
        start: 0,
        end: data.length,
        compressed: true,
      }))
      const spread = (keyOf: (i: number) => number): ArrayBuffer =>
        soundfont(
          PIANO,
          [{ zones: samples.map((_, i) => [keys(keyOf(i), keyOf(i)), sample(i)]) }],
          { smpl: data, samples },
        )
      expect(checkSoundfont(spread(() => 60))).toMatch(/unpack/)
      expect(checkSoundfont(spread((i) => 40 + i))).toBeNull()
    })

    it('counts uncompressed audio too, but only what one velocity plays', () => {
      // Shared audio: 8 MB in the file, 16 MB once unpacked, 320 MB for all twenty.
      const smpl = new Uint8Array(8 << 20)
      const samples = Array.from({ length: 20 }, () => ({ start: 0, end: 4 << 20 }))
      const layered = (velocities: (i: number) => [number, number]): ArrayBuffer =>
        soundfont(PIANO, [{ zones: samples.map((_, i) => [[44, ...velocities(i)], sample(i)]) }], {
          smpl,
          samples,
        })
      expect(checkSoundfont(layered(() => [0, 127]))).toMatch(/unpack/)
      expect(checkSoundfont(layered((i) => [i * 6, i * 6 + 5]))).toBeNull()
    })

    it('stays quick when every key of every preset needs a closer look', () => {
      const smpl = new Uint8Array(8 << 20)
      const samples = Array.from({ length: 900 }, () => ({ start: 0, end: 128 << 10 }))
      const zones = samples.map((_, i): Zone => [[44, i % 128, i % 128], sample(i)])
      const presets = Array.from({ length: 20_000 }, () => ({
        program: 0,
        bank: 0,
        zones: [[instrument(0)]],
      }))
      const file = soundfont(presets, [{ zones }], { smpl, samples })
      const start = performance.now()
      expect(checkSoundfont(file)).toMatch(/complicated/)
      expect(performance.now() - start).toBeLessThan(2000)
    })

    it('refuses a second stream hidden behind junk', () => {
      expect(checkSoundfont(compressed(concat(ogg(10), new Uint8Array(9), ogg(51_000))))).toMatch(
        /Ogg/,
      )
    })

    it('refuses a huge loop on a compressed sample, which the library allocates', () => {
      expect(checkSoundfont(compressed(ogg(10), 0xffffffff))).toMatch(/loop/)
    })
  })

  describe('time', () => {
    it('refuses zones that run backwards', () => {
      const count = 60_000
      const bags = Array.from({ length: count }, (_, i) => [i % 2 ? count : 0, 0]).flat()
      const ibag = words([...bags, 0, 0])
      const igen = words([...Array.from({ length: count }, () => [53, 0]).flat(), 0, 0])
      const file = build({ ibag, igen })
      chunkBody(file, 'inst').setUint16(22 + 20, count, true)
      const start = performance.now()
      expect(checkSoundfont(file)).toMatch(/order/)
      expect(performance.now() - start).toBeLessThan(1000)
    })

    it('refuses modulators that run backwards or outside their table', () => {
      const imod = new Uint8Array(40)
      expect(checkSoundfont(build({ imod, ibag: words([0, 3, 2, 0]) }))).toMatch(/order/)
      expect(checkSoundfont(build({ imod, ibag: words([0, 0, 2, 9]) }))).toMatch(/outside/)
    })

    it('refuses a zone with thousands of modulators, which the library compares in pairs', () => {
      const imod = new Uint8Array(10 * 5001)
      expect(checkSoundfont(build({ imod, ibag: words([0, 0, 2, 5000]) }))).toMatch(/zone/)
    })

    it('refuses thousands of layers on one key', () => {
      const zone = [keys(60, 60), sample(0)]
      const layered = (n: number): ArrayBuffer =>
        soundfont(
          [{ program: 0, bank: 0, zones: Array.from({ length: n }, () => [instrument(0)]) }],
          [{ zones: Array.from({ length: n }, () => zone) }],
        )
      expect(checkSoundfont(layered(100))).toMatch(/layers/)
      expect(checkSoundfont(layered(20))).toBeNull()
    })
  })

  it('refuses a file cut off anywhere before its tables end', () => {
    const whole = build()
    for (let length = 0; length < whole.byteLength - 46; length++) {
      expect(() => checkSoundfont(whole.slice(0, length))).not.toThrow()
      expect(checkSoundfont(whole.slice(0, length)), String(length)).not.toBeNull()
    }
  })

  it('never throws, whatever a byte is changed to', () => {
    const whole = new Uint8Array(build())
    for (let at = 0; at < whole.length; at++) {
      for (const value of [0, 1, 0x7f, 0xff]) {
        const changed = whole.slice()
        changed[at] = value
        expect(() => checkSoundfont(changed.buffer)).not.toThrow()
      }
    }
  })

  it('refuses an oversized INFO list', () => {
    expect(checkSoundfont(build({ info: [chunk('ICMT', new Uint8Array(2 << 20))] }))).not.toBeNull()
  })
})

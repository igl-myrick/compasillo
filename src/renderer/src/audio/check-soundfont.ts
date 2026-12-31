// Refuses a soundfont that is broken, or built to use up memory or time, before the
// synth library sees it. The library trusts the numbers in the file: a 1 MB file can
// make it take gigabytes, and running out crashes the page with unsaved work in it.
//
// Every loop here is bounded by the size of the file's tables, whose indexes are 16-bit.

const MB = 1024 * 1024

// Real files stay far below these. The bundled piano: 10 MB of sound that unpacks to
// 240 MB, a longest sample of 21 seconds, and a few layers on a key.
/** Samples may share the same audio. This bounds what is read here and unpacked later. */
const copyLimit = (fileSize: number): number => Math.max(256 * MB, 2 * fileSize)
/**
 * What one key press may unpack. The synth keeps a budget of its
 * own (`UNPACKED_BUDGET`), but can't release what is sounding.
 */
const MAX_UNPACKED_PER_KEY = 256 * MB
/** Zones looked at to tell velocities apart, at some 100 million a second. */
const MAX_ZONE_VISITS = 50_000_000
/** About 7 minutes at 48 kHz. */
const MAX_SAMPLE_FRAMES = 20_000_000
const BYTES_PER_FRAME = 4
/** Sample zones that answer to one key of one preset, over all velocities. */
const MAX_LAYERS = 1024
/** The library compares a zone's modulators in pairs. */
const MAX_ZONE_MODULATORS = 512
const MAX_INFO_BYTES = MB

const KEYS = 128
const GEN_INSTRUMENT = 41
const GEN_KEY_RANGE = 43
const GEN_VELOCITY_RANGE = 44
const GEN_SAMPLE_ID = 53
const COMPRESSED = 0x10

const HEADER = 8
const BAG = 4
const GENERATOR = 4
const MODULATOR = 10
const SAMPLE = 46

/** Thrown and caught in this file only. */
class Refused extends Error {}
const refuse = (why: string): never => {
  throw new Refused(why)
}

type Chunk = { id: string; view: DataView }

const text = (view: DataView, at: number, length: number): string => {
  let out = ''
  for (let i = 0; i < length; i++) out += String.fromCharCode(view.getUint8(at + i))
  return out
}

/** The chunk at `at`, which has to fit in the view. */
const chunkAt = (view: DataView, at: number): Chunk => {
  if (at + HEADER > view.byteLength) return refuse('The file is cut off.')
  const size = view.getUint32(at + 4, true)
  if (at + HEADER + size > view.byteLength) return refuse('The file is cut off.')
  return {
    id: text(view, at, 4),
    view: new DataView(view.buffer, view.byteOffset + at + HEADER, size),
  }
}

/** Chunks are padded to an even length. */
const after = (at: number, chunk: Chunk): number =>
  at + HEADER + chunk.view.byteLength + (chunk.view.byteLength % 2)

/** The list has to be the one expected here, since the library reads them in this order. */
const listAt = (view: DataView, at: number, type: string): Chunk => {
  const chunk = chunkAt(view, at)
  if (chunk.id !== 'LIST' || chunk.view.byteLength < 4 || text(chunk.view, 0, 4) !== type) {
    refuse(`The ${type} list isn't where it belongs.`)
  }
  return chunk
}

const checkInfo = (info: Chunk): void => {
  if (info.view.byteLength > MAX_INFO_BYTES) refuse('The INFO list is too large.')
  for (let at = 4; at < info.view.byteLength;) {
    const chunk = chunkAt(info.view, at)
    // Extended files widen the indexes past the 16 bits this check counts on.
    if (chunk.id === 'LIST') refuse('Extended soundfonts are not supported.')
    if (chunk.id === 'DMOD' && chunk.view.byteLength > MODULATOR * MAX_ZONE_MODULATORS) {
      refuse('There are too many default modulators.')
    }
    at = after(at, chunk)
  }
}

type Zone = {
  low: number
  high: number
  softest: number
  loudest: number
  target: number | null
}
type Tables = { headers: DataView; bags: DataView; generators: DataView; modulators: DataView }

/** The zones of each preset or instrument, once its indexes are known to be in order. */
const zonesOf = (
  { headers, bags, generators, modulators }: Tables,
  headerSize: number,
  targetGenerator: number,
): Zone[][] => {
  const bagCount = Math.floor(bags.byteLength / BAG)
  const ends = [
    Math.floor(generators.byteLength / GENERATOR),
    Math.floor(modulators.byteLength / MODULATOR),
  ] as const
  const previous = [0, 0]
  for (let bag = 0; bag < bagCount; bag++) {
    for (const column of [0, 1] as const) {
      const index = bags.getUint16(bag * BAG + column * 2, true)
      const before = previous[column] ?? 0
      if (index < before) refuse('A table is out of order.')
      if (index > ends[column]) refuse('A table points outside the file.')
      if (column === 1 && bag > 0 && index - before > MAX_ZONE_MODULATORS) {
        refuse('A zone has too many modulators.')
      }
      previous[column] = index
    }
  }

  // The last header only marks where the one before it ends.
  const count = Math.floor(headers.byteLength / headerSize) - 1
  const bagOf = (i: number): number =>
    // The bag index is 24 bytes into a preset header and 20 into an instrument header.
    headers.getUint16(i * headerSize + (headerSize === 38 ? 24 : 20), true)
  const owners: Zone[][] = []
  for (let i = 0; i < count; i++) {
    const [first, end] = [bagOf(i), bagOf(i + 1)]
    if (end < first) refuse('A table is out of order.')
    if (end >= bagCount) refuse('A table points outside the file.')
    const zones: Zone[] = []
    let shared = { low: 0, high: KEYS - 1, softest: 0, loudest: KEYS - 1 }
    for (let bag = first; bag < end; bag++) {
      const zone: Zone = { ...shared, target: null }
      const last = bags.getUint16((bag + 1) * BAG, true)
      for (let g = bags.getUint16(bag * BAG, true); g < last; g++) {
        const at = g * GENERATOR
        const type = generators.getUint16(at, true)
        if (type === GEN_KEY_RANGE) {
          zone.low = generators.getUint8(at + 2)
          zone.high = Math.min(KEYS - 1, generators.getUint8(at + 3))
        } else if (type === GEN_VELOCITY_RANGE) {
          zone.softest = generators.getUint8(at + 2)
          zone.loudest = Math.min(KEYS - 1, generators.getUint8(at + 3))
        } else if (type === targetGenerator) {
          zone.target = generators.getUint16(at + 2, true)
        }
      }
      // A first zone without a target holds what the others fall back on.
      if (bag === first && zone.target === null) {
        const { low, high, softest, loudest } = zone
        shared = { low, high, softest, loudest }
      }
      if (zone.target !== null) zones.push(zone)
    }
    owners.push(zones)
  }
  return owners
}

/**
 * The most one velocity of a key unpacks to. Loud and soft notes usually have samples of
 * their own, which never play together.
 */
const mostAtOnce = (
  key: number,
  zones: Zone[],
  instruments: Zone[][],
  unpacked: number[],
  visit: (count: number) => void,
): number => {
  // What each velocity adds to the one below it.
  const steps = new Float64Array(KEYS + 1)
  visit(zones.length)
  for (const outer of zones) {
    if (outer.target === null || key < outer.low || key > outer.high) continue
    const inner = instruments[outer.target] ?? []
    visit(inner.length)
    for (const zone of inner) {
      if (zone.target === null || key < zone.low || key > zone.high) continue
      const from = Math.max(outer.softest, zone.softest)
      const to = Math.min(outer.loudest, zone.loudest)
      if (from > to) continue
      const size = unpacked[zone.target] ?? 0
      steps[from] = (steps[from] ?? 0) + size
      steps[to + 1] = (steps[to + 1] ?? 0) - size
    }
  }
  let most = 0
  let now = 0
  for (const step of steps) {
    now += step
    most = Math.max(most, now)
  }
  return most
}

/** How many sample zones one key press could start, and how much they'd unpack to. */
const checkLayers = (presets: Zone[][], instruments: Zone[][], unpacked: number[]): void => {
  const perInstrument = instruments.map((zones) => {
    const counts = new Uint32Array(KEYS)
    const sizes = new Float64Array(KEYS)
    for (const { low, high, target } of zones) {
      const size = target === null ? 0 : (unpacked[target] ?? 0)
      for (let key = low; key <= high; key++) {
        counts[key] = (counts[key] ?? 0) + 1
        sizes[key] = (sizes[key] ?? 0) + size
      }
    }
    return { counts, sizes }
  })
  let visits = 0
  const visit = (count: number): void => {
    visits += count
    if (visits > MAX_ZONE_VISITS) refuse('The zones are too complicated.')
  }
  for (const zones of presets) {
    const layers = new Uint32Array(KEYS)
    const total = new Float64Array(KEYS)
    for (const { low, high, target } of zones) {
      const instrument = target === null ? undefined : perInstrument[target]
      if (!instrument) continue
      for (let key = low; key <= high; key++) {
        const sum = (layers[key] ?? 0) + (instrument.counts[key] ?? 0)
        if (sum > MAX_LAYERS) refuse('A key has too many layers.')
        layers[key] = sum
        total[key] = (total[key] ?? 0) + (instrument.sizes[key] ?? 0)
      }
    }
    // The total covers every velocity, so most files are done here.
    for (let key = 0; key < KEYS; key++) {
      if ((total[key] ?? 0) <= MAX_UNPACKED_PER_KEY) continue
      if (mostAtOnce(key, zones, instruments, unpacked, visit) > MAX_UNPACKED_PER_KEY) {
        refuse('A key unpacks into too much audio.')
      }
    }
  }
}

const isPage = (view: DataView, at: number): boolean =>
  at + 27 <= view.byteLength && text(view, at, 4) === 'OggS'

/**
 * The most frames an Ogg Vorbis stream can unpack to: a packet gives at most half the
 * larger block size. Real streams come within 20% of it.
 */
const mostFrames = (stream: DataView): number => {
  // The library plays silence for a sample it can't decode.
  if (!isPage(stream, 0)) return 0
  const id = 27 + stream.getUint8(26)
  if (id + 29 > stream.byteLength || text(stream, id + 1, 6) !== 'vorbis') return 0
  const channels = stream.getUint8(id + 11)
  const blockSize = 2 ** (stream.getUint8(id + 28) >> 4)
  // The packet that a cut-off stream ends in.
  let packets = 1
  let at = 0
  while (isPage(stream, at)) {
    const segments = stream.getUint8(at + 26)
    let body = 0
    for (let i = 0; i < segments && at + 27 + i < stream.byteLength; i++) {
      const length = stream.getUint8(at + 27 + i)
      body += length
      // A full segment carries on in the next one.
      if (length < 255) packets++
    }
    at += 27 + segments + body
  }
  // A decoder skips junk to find the next page, so nothing may hide behind it.
  for (; at + 4 <= stream.byteLength; at++) {
    if (stream.getUint8(at) === 0x4f && text(stream, at, 4) === 'OggS') {
      refuse('An Ogg stream has gaps.')
    }
  }
  return (packets * channels * blockSize) / 2
}

/**
 * Returns how many bytes each sample takes once it's ready to play.
 * `audio` runs from the start of the sample data to the end of the file.
 */
const checkSamples = (headers: DataView, audio: DataView, fileSize: number): number[] => {
  const count = Math.floor(headers.byteLength / SAMPLE) - 1
  let copied = 0
  const unpacked = new Array<number>(Math.max(0, count)).fill(0)
  for (let i = 0; i < count; i++) {
    const at = i * SAMPLE
    const compressed = (headers.getUint16(at + 44, true) & COMPRESSED) !== 0
    // Compressed samples are placed in bytes, the others in 16-bit frames.
    const unit = compressed ? 1 : 2
    const start = Math.min(audio.byteLength, headers.getUint32(at + 20, true) * unit)
    const end = Math.min(audio.byteLength, headers.getUint32(at + 24, true) * unit)
    const size = Math.max(0, end - start)
    copied += size
    // This also bounds how much is read below, when samples share a stream.
    if (copied > copyLimit(fileSize)) refuse('The samples need too much audio.')
    if (!compressed) {
      unpacked[i] = (size / unit) * BYTES_PER_FRAME
      continue
    }

    if (headers.getUint32(at + 32, true) > MAX_SAMPLE_FRAMES) refuse('A loop is too long.')
    const frames = mostFrames(new DataView(audio.buffer, audio.byteOffset + start, size))
    if (frames > MAX_SAMPLE_FRAMES) refuse('A compressed sample is too long.')
    unpacked[i] = frames * BYTES_PER_FRAME
  }
  return unpacked
}

const PRESET_TABLES = [
  'phdr',
  'pbag',
  'pmod',
  'pgen',
  'inst',
  'ibag',
  'imod',
  'igen',
  'shdr',
] as const

const check = (bytes: ArrayBuffer): void => {
  const file = new DataView(bytes)
  if (file.byteLength < 12 || text(file, 0, 4) !== 'RIFF' || text(file, 8, 4) !== 'sfbk') {
    refuse("The file isn't a SoundFont 2 or 3 file.")
  }
  const info = listAt(file, 12, 'INFO')
  checkInfo(info)

  const audioListAt = after(12, info)
  const audioList = listAt(file, audioListAt, 'sdta')
  if (audioList.view.byteLength % 2 !== 0) refuse('The sample data has an odd length.')
  const smpl = chunkAt(audioList.view, 4)
  if (smpl.id !== 'smpl') refuse('There is no sample data.')

  const presetData = listAt(file, after(audioListAt, audioList), 'pdta')
  const tables = new Map<string, DataView>()
  let at = 4
  for (const id of PRESET_TABLES) {
    const chunk = chunkAt(presetData.view, at)
    if (chunk.id !== id) refuse(`The ${id} table isn't where it belongs.`)
    tables.set(id, chunk.view)
    at = after(at, chunk)
  }
  const table = (id: (typeof PRESET_TABLES)[number]): DataView =>
    tables.get(id) ?? refuse(`There is no ${id} table.`)

  const presets = zonesOf(
    {
      headers: table('phdr'),
      bags: table('pbag'),
      generators: table('pgen'),
      modulators: table('pmod'),
    },
    38,
    GEN_INSTRUMENT,
  )
  const instruments = zonesOf(
    {
      headers: table('inst'),
      bags: table('ibag'),
      generators: table('igen'),
      modulators: table('imod'),
    },
    22,
    GEN_SAMPLE_ID,
  )
  // The library cuts samples at the end of the file, not of the sample data.
  const audio = new DataView(bytes, smpl.view.byteOffset)
  checkLayers(presets, instruments, checkSamples(table('shdr'), audio, file.byteLength))
}

/** Why the file is refused, for the log, or null when it's safe to load. Never throws. */
export const checkSoundfont = (bytes: ArrayBuffer): string | null => {
  try {
    check(bytes)
    return null
  } catch (error) {
    if (error instanceof Refused) return error.message
    // Something read past an end that the checks above missed: still a broken file.
    return `The file can't be read: ${String(error)}`
  }
}

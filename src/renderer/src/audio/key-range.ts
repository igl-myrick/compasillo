// Reads which keys a soundfont's piano preset covers, straight from the SF2/SF3
// preset data (the `pdta` list; SF3 differs from SF2 only in its sample data).
// spessasynth_lib keeps the parsed bank inside the worklet, so the main thread
// reads the few records it needs itself.

export type KeyRange = { low: number; high: number }

const GEN_INSTRUMENT = 41
const GEN_KEY_RANGE = 43
const GEN_SAMPLE_ID = 53

const PHDR_SIZE = 38
const INST_SIZE = 22
const BAG_SIZE = 4
const GEN_SIZE = 4

type Chunks = Map<string, DataView>

const fourCC = (view: DataView, at: number): string =>
  String.fromCharCode(
    view.getUint8(at),
    view.getUint8(at + 1),
    view.getUint8(at + 2),
    view.getUint8(at + 3),
  )

/** The sub-chunks of the `pdta` list, by id; null when the file isn't a soundfont. */
const pdtaChunks = (bytes: ArrayBuffer): Chunks | null => {
  const file = new DataView(bytes)
  if (file.byteLength < 12 || fourCC(file, 0) !== 'RIFF' || fourCC(file, 8) !== 'sfbk') {
    return null
  }
  let at = 12
  while (at + 8 <= file.byteLength) {
    const id = fourCC(file, at)
    const size = file.getUint32(at + 4, true)
    const body = at + 8
    if (id === 'LIST' && body + 4 <= file.byteLength && fourCC(file, body) === 'pdta') {
      const chunks: Chunks = new Map()
      const end = Math.min(body + size, file.byteLength)
      let sub = body + 4
      while (sub + 8 <= end) {
        const subSize = file.getUint32(sub + 4, true)
        if (sub + 8 + subSize > end) return null
        chunks.set(fourCC(file, sub), new DataView(bytes, sub + 8, subSize))
        sub += 8 + subSize + (subSize % 2)
      }
      return chunks
    }
    // Chunks are padded to an even length.
    at = body + size + (size % 2)
  }
  return null
}

type Zone = { keyRange: KeyRange | null; target: number | null }

/**
 * Steps the whole read may still take. It runs synchronously on the renderer's main
 * thread, so a hostile file must not be able to make it loop for long: a valid file
 * never needs more than its tables' sizes allow (see readKeyRange).
 */
type Budget = { left: number }

const spend = (budget: Budget, steps: number): boolean => {
  budget.left -= steps
  return budget.left >= 0
}

/**
 * The SF2 spec requires each record's bag (or generator) index to be at least the
 * previous one's, so zones never overlap; anything else is treated as malformed.
 */
const nonDecreasing = (view: DataView, recordSize: number, offset: number): boolean => {
  let previous = 0
  for (let at = 0; at + recordSize <= view.byteLength; at += recordSize) {
    const index = view.getUint16(at + offset, true)
    if (index < previous) return false
    previous = index
  }
  return true
}

/**
 * The zones of record `index` in a header chunk (phdr or inst), each with its key
 * range and the instrument or sample it points at (null for a global zone). Null
 * when the indices run backwards or past their table: a hostile file must not make
 * this loop for long, since it runs on the renderer's main thread.
 */
const zonesOf = (
  headers: DataView,
  headerSize: number,
  bagOffset: number,
  index: number,
  bags: DataView,
  gens: DataView,
  terminal: number,
  budget: Budget,
): Zone[] | null => {
  if ((index + 2) * headerSize > headers.byteLength) return null
  const bagStart = headers.getUint16(index * headerSize + bagOffset, true)
  const bagEnd = headers.getUint16((index + 1) * headerSize + bagOffset, true)
  // bags[bagEnd] is read too: it holds where the last zone's generators end.
  if (bagEnd < bagStart || bagEnd * BAG_SIZE + 2 > bags.byteLength) return null
  const genCount = Math.floor(gens.byteLength / GEN_SIZE)
  const zones: Zone[] = []
  for (let bag = bagStart; bag < bagEnd; bag++) {
    const genStart = bags.getUint16(bag * BAG_SIZE, true)
    const genEnd = bags.getUint16((bag + 1) * BAG_SIZE, true)
    if (genEnd < genStart || genEnd > genCount) return null
    if (!spend(budget, 1 + genEnd - genStart)) return null
    const zone: Zone = { keyRange: null, target: null }
    for (let gen = genStart; gen < genEnd; gen++) {
      const oper = gens.getUint16(gen * GEN_SIZE, true)
      if (oper === GEN_KEY_RANGE) {
        zone.keyRange = {
          low: gens.getUint8(gen * GEN_SIZE + 2),
          high: gens.getUint8(gen * GEN_SIZE + 3),
        }
      } else if (oper === terminal) {
        zone.target = gens.getUint16(gen * GEN_SIZE + 2, true)
      }
    }
    zones.push(zone)
  }
  return zones
}

const KEYS = 128
const FULL: KeyRange = { low: 0, high: KEYS - 1 }

/** Which keys any of an instrument's sample zones covers; null if it is malformed. */
const coverageOf = (
  inst: DataView,
  instrument: number,
  ibag: DataView,
  igen: DataView,
  budget: Budget,
): Uint8Array | null => {
  const zones = zonesOf(inst, INST_SIZE, 20, instrument, ibag, igen, GEN_SAMPLE_ID, budget)
  if (!zones) return null
  const global = zones[0]?.target === null ? zones[0].keyRange : null
  const covered = new Uint8Array(KEYS)
  for (const zone of zones) {
    if (zone.target === null) continue
    const { low, high } = zone.keyRange ?? global ?? FULL
    if (!spend(budget, KEYS)) return null
    for (let key = low; key <= Math.min(high, KEYS - 1); key++) covered[key] = 1
  }
  return covered
}

/**
 * The lowest and highest key that any zone of the piano preset (bank 0, program 0,
 * else the first preset) maps to a sample. Null when the data can't be read or no
 * zone plays anything.
 */
export const readKeyRange = (bytes: ArrayBuffer): KeyRange | null => {
  const chunks = pdtaChunks(bytes)
  const phdr = chunks?.get('phdr')
  const pbag = chunks?.get('pbag')
  const pgen = chunks?.get('pgen')
  const inst = chunks?.get('inst')
  const ibag = chunks?.get('ibag')
  const igen = chunks?.get('igen')
  if (!phdr || !pbag || !pgen || !inst || !ibag || !igen) return null
  if (
    !nonDecreasing(phdr, PHDR_SIZE, 24) ||
    !nonDecreasing(inst, INST_SIZE, 20) ||
    !nonDecreasing(pbag, BAG_SIZE, 0) ||
    !nonDecreasing(ibag, BAG_SIZE, 0)
  ) {
    return null
  }
  // With ordered indices each bag and generator is visited at most once (instruments
  // are cached), plus one 128-key fill per zone. Twice that is ample for a valid file.
  const bagCount = (pbag.byteLength + ibag.byteLength) / BAG_SIZE
  const genCount = (pgen.byteLength + igen.byteLength) / GEN_SIZE
  const budget: Budget = { left: 2 * (bagCount + genCount + KEYS * (bagCount + 1)) }

  // The last header of each list is a terminator, so real records are count - 1.
  const presets = Math.floor(phdr.byteLength / PHDR_SIZE) - 1
  const instruments = Math.floor(inst.byteLength / INST_SIZE) - 1
  if (presets < 1) return null
  let preset = 0
  for (let i = 0; i < presets; i++) {
    const program = phdr.getUint16(i * PHDR_SIZE + 20, true)
    const bank = phdr.getUint16(i * PHDR_SIZE + 22, true)
    if (bank === 0 && program === 0) {
      preset = i
      break
    }
  }

  const presetZones = zonesOf(phdr, PHDR_SIZE, 24, preset, pbag, pgen, GEN_INSTRUMENT, budget)
  if (!presetZones) return null
  // A first zone that points at nothing is the global zone: its range is the default.
  const presetGlobal = presetZones[0]?.target === null ? presetZones[0].keyRange : null
  // Many preset zones may share an instrument (velocity layers); each is read once.
  const coverage = new Map<number, Uint8Array | null>()
  let low = KEYS
  let high = -1
  for (const pzone of presetZones) {
    if (pzone.target === null || pzone.target >= instruments) continue
    let covered = coverage.get(pzone.target)
    if (covered === undefined) {
      covered = coverageOf(inst, pzone.target, ibag, igen, budget)
      coverage.set(pzone.target, covered)
    }
    if (!covered) return null
    const range = pzone.keyRange ?? presetGlobal ?? FULL
    if (!spend(budget, KEYS)) return null
    for (let key = range.low; key <= Math.min(range.high, KEYS - 1); key++) {
      if (!covered[key]) continue
      low = Math.min(low, key)
      high = Math.max(high, key)
    }
  }
  return high >= 0 ? { low, high } : null
}

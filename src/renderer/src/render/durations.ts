// Note lengths in musical words (UI_SPEC §6.3). Pure: the strip passes in the measure
// length, so this knows nothing about meters or the project.
import { GRID_TICKS, type GridId } from '../model/grid'

// Plain and triplet grid values, longest first, with the words the strip uses.
const VALUES: ReadonlyArray<{ ticks: number; name: string }> = (
  [
    ['whole', 'whole'],
    ['half', 'half'],
    ['half-triplet', 'half triplet'],
    ['quarter', 'quarter'],
    ['quarter-triplet', 'quarter triplet'],
    ['eighth', 'eighth'],
    ['eighth-triplet', 'eighth triplet'],
    ['16th', 'sixteenth'],
    ['16th-triplet', 'sixteenth triplet'],
    ['32nd', '32nd'],
    ['32nd-triplet', '32nd triplet'],
    ['64th', '64th'],
    ['64th-triplet', '64th triplet'],
  ] as ReadonlyArray<[GridId, string]>
).map(([id, name]) => ({ ticks: GRID_TICKS[id], name }))

// Only plain values have dotted forms; a dot adds half again.
const DOTTED = new Map<number, string>(
  VALUES.filter((v) => !v.name.endsWith('triplet')).map((v) => [
    (v.ticks * 3) / 2,
    `dotted ${v.name}`,
  ]),
)
const SINGLE = new Map<number, string>([
  ...VALUES.map((v): [number, string] => [v.ticks, v.name]),
  ...DOTTED,
])

const nearest = (ticks: number): string => {
  let best = VALUES[0]
  for (const v of VALUES) {
    // Longest first, so a strict comparison keeps the longer value on a tie.
    if (best && Math.abs(v.ticks - ticks) < Math.abs(best.ticks - ticks)) best = v
  }
  return `~ ${best?.name ?? ''}`
}

/** A single value, else two values summed (larger first), else the nearest with "~". */
const describeShort = (ticks: number): string => {
  const single = SINGLE.get(ticks)
  if (single) return single
  for (const first of VALUES) {
    const second = VALUES.find((v) => v.ticks <= first.ticks && v.ticks === ticks - first.ticks)
    if (second) return `${first.name} + ${second.name}`
  }
  return nearest(ticks)
}

export const describeLength = (ticks: number, measureTicks: number): string => {
  const measures = measureTicks > 0 ? Math.floor(ticks / measureTicks) : 0
  if (measures === 0) return describeShort(ticks)
  const whole = measures === 1 ? '1 measure' : `${String(measures)} measures`
  const rest = ticks - measures * measureTicks
  return rest > 0 ? `${whole} + ${describeShort(rest)}` : whole
}

/** One description when every note has the same length, else "mixed". */
export const describeSelectionLength = (
  lengths: readonly number[],
  measureTicks: number,
): string => {
  const [first] = lengths
  if (first === undefined) return ''
  return lengths.every((l) => l === first) ? describeLength(first, measureTicks) : 'mixed'
}

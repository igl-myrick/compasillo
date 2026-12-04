// Tempo, meter and key marker commands. Markers are identified by tick, which is
// unique per marker type. Meter edits re-bar everything after them (D11): notes and
// tempo markers keep their ticks, while meter and key markers left off a measure
// start move to the next one. A re-bar that would put two markers of one type on
// the same tick is refused as a whole, so no marker is ever dropped.
import { LIMITS, MAX_TICK } from '@shared/constants'
import { keySchema, meterSchema } from '@shared/project-schema'
import { edit } from '../immer'
import { isMeasureStart, nextMeasureStartAtOrAfter } from '../time/meter'
import { roundBpm } from '../time/tempo'
import type { Key, KeyChange, Meter, MeterChange, Project } from '../types'
import { invalid, type Command, type CommandResult, type MarkerCollision } from './types'

const isTick = (tick: number) => Number.isSafeInteger(tick) && tick >= 0 && tick <= MAX_TICK

const insertSorted = <T extends { tick: number }>(list: readonly T[], item: T): T[] =>
  [...list, item].sort((a, b) => a.tick - b.tick)

const has = (list: readonly { tick: number }[], tick: number) => list.some((m) => m.tick === tick)

/** Shared add/change/remove preconditions. Returns a refusal or null. */
const checkTarget = (
  list: readonly { tick: number }[],
  tick: number,
  op: 'add' | 'change' | 'remove',
  label: string,
): CommandResult | null => {
  if (!isTick(tick)) return invalid(`${label} tick must be a whole number from 0 to ${MAX_TICK}`)
  if (op === 'add' && has(list, tick)) return invalid(`A ${label} already exists at tick ${tick}`)
  if (op !== 'add' && !has(list, tick)) return invalid(`No ${label} at tick ${tick}`)
  if (op === 'remove' && tick === 0) return invalid(`The ${label} at tick 0 can't be removed`)
  return null
}

// ---- Tempo ----

const checkBpm = (bpm: number): number | null => {
  const rounded = roundBpm(bpm)
  return Number.isFinite(rounded) && rounded >= LIMITS.bpm[0] && rounded <= LIMITS.bpm[1]
    ? rounded
    : null
}

export const addTempoChange: Command<{ tick: number; bpm: number }> = (project, { tick, bpm }) => {
  const refused = checkTarget(project.tempoChanges, tick, 'add', 'tempo change')
  if (refused) return refused
  const rounded = checkBpm(bpm)
  if (rounded === null) return invalid('Tempo must be from 10 to 400')
  return edit(project, (draft) => {
    draft.tempoChanges = insertSorted(draft.tempoChanges, { tick, bpm: rounded })
  })
}

export const changeTempoChange: Command<{ tick: number; bpm: number }> = (
  project,
  { tick, bpm },
) => {
  const refused = checkTarget(project.tempoChanges, tick, 'change', 'tempo change')
  if (refused) return refused
  const rounded = checkBpm(bpm)
  if (rounded === null) return invalid('Tempo must be from 10 to 400')
  return edit(project, (draft) => {
    const marker = draft.tempoChanges.find((m) => m.tick === tick)
    if (marker) marker.bpm = rounded
  })
}

export const removeTempoChange: Command<{ tick: number }> = (project, { tick }) => {
  const refused = checkTarget(project.tempoChanges, tick, 'remove', 'tempo change')
  if (refused) return refused
  return edit(project, (draft) => {
    draft.tempoChanges = draft.tempoChanges.filter((m) => m.tick !== tick)
  })
}

// ---- Re-barring ----

type Rebarred = { meters: MeterChange[]; keys: KeyChange[] }

/**
 * Re-bars the markers after a meter edit. Each later meter marker is judged against
 * the meters before it as already moved; key markers against the final meters.
 */
const rebar = (
  meters: readonly MeterChange[],
  keys: readonly KeyChange[],
): Rebarred | MarkerCollision[] => {
  const collisions: MarkerCollision[] = []
  const [first, ...rest] = meters
  if (!first) return collisions
  const newMeters: MeterChange[] = [first]
  // Original tick of each entry in newMeters, to report where a marker moved from.
  const fromTicks: number[] = [first.tick]
  const reported = new Set<number>()
  const report = (fromTick: number, toTick: number) => {
    // Only moved markers are listed (like keys below), each once.
    if (fromTick === toTick || reported.has(fromTick)) return
    reported.add(fromTick)
    collisions.push({ type: 'meter', fromTick, toTick })
  }
  for (const m of rest) {
    const previous = newMeters[newMeters.length - 1]?.tick ?? 0
    // A marker can't end up at or before one that was moved past it.
    const toTick = nextMeasureStartAtOrAfter(newMeters, Math.max(m.tick, previous))
    if (toTick === previous) {
      report(fromTicks[fromTicks.length - 1] ?? previous, previous)
      report(m.tick, toTick)
    } else {
      newMeters.push({ ...m, tick: toTick })
      fromTicks.push(m.tick)
    }
  }

  const moved = keys.map((k) => ({
    key: k,
    toTick: k.tick === 0 ? 0 : nextMeasureStartAtOrAfter(newMeters, k.tick),
  }))
  const countAt = new Map<number, number>()
  for (const { toTick } of moved) countAt.set(toTick, (countAt.get(toTick) ?? 0) + 1)
  for (const { key, toTick } of moved) {
    if (key.tick !== toTick && (countAt.get(toTick) ?? 0) > 1) {
      collisions.push({ type: 'key', fromTick: key.tick, toTick })
    }
  }

  if (collisions.length > 0) return collisions
  return { meters: newMeters, keys: moved.map(({ key, toTick }) => ({ ...key, tick: toTick })) }
}

const applyMeters = (project: Project, meters: readonly MeterChange[]): CommandResult => {
  const result = rebar(meters, project.keyChanges)
  if (Array.isArray(result)) return { ok: false, reason: 'marker-collision', markers: result }
  const pastCap = [...result.meters, ...result.keys].find((m) => m.tick > MAX_TICK)
  if (pastCap) {
    return invalid(`Re-barring would move a marker past the length cap (tick ${MAX_TICK})`)
  }
  return edit(project, (draft) => {
    draft.meterChanges = result.meters
    draft.keyChanges = result.keys
  })
}

// ---- Meter ----

const parseMeter = (meter: Meter): Meter | null => {
  const parsed = meterSchema.safeParse(meter)
  return parsed.success ? parsed.data : null
}

const metersBefore = (meters: readonly MeterChange[], tick: number) =>
  meters.filter((m) => m.tick < tick)

export const addMeterChange: Command<{ tick: number; meter: Meter }> = (
  project,
  { tick, meter },
) => {
  const refused = checkTarget(project.meterChanges, tick, 'add', 'meter change')
  if (refused) return refused
  const valid = parseMeter(meter)
  if (!valid) return invalid('Not an allowed meter')
  if (!isMeasureStart(metersBefore(project.meterChanges, tick), tick)) {
    return { ok: false, reason: 'not-measure-start', tick }
  }
  return applyMeters(project, insertSorted(project.meterChanges, { tick, ...valid }))
}

export const changeMeterChange: Command<{ tick: number; meter: Meter }> = (
  project,
  { tick, meter },
) => {
  const refused = checkTarget(project.meterChanges, tick, 'change', 'meter change')
  if (refused) return refused
  const valid = parseMeter(meter)
  if (!valid) return invalid('Not an allowed meter')
  return applyMeters(
    project,
    project.meterChanges.map((m) => (m.tick === tick ? { tick, ...valid } : m)),
  )
}

export const removeMeterChange: Command<{ tick: number }> = (project, { tick }) => {
  const refused = checkTarget(project.meterChanges, tick, 'remove', 'meter change')
  if (refused) return refused
  return applyMeters(
    project,
    project.meterChanges.filter((m) => m.tick !== tick),
  )
}

// ---- Key ----

const parseKey = (key: Key): Key | null => {
  const parsed = keySchema.safeParse(key)
  return parsed.success ? parsed.data : null
}

export const addKeyChange: Command<{ tick: number; key: Key }> = (project, { tick, key }) => {
  const refused = checkTarget(project.keyChanges, tick, 'add', 'key change')
  if (refused) return refused
  const valid = parseKey(key)
  if (!valid) return invalid('Not a conventional key')
  if (!isMeasureStart(project.meterChanges, tick)) {
    return { ok: false, reason: 'not-measure-start', tick }
  }
  return edit(project, (draft) => {
    draft.keyChanges = insertSorted(draft.keyChanges, { tick, ...valid })
  })
}

export const changeKeyChange: Command<{ tick: number; key: Key }> = (project, { tick, key }) => {
  const refused = checkTarget(project.keyChanges, tick, 'change', 'key change')
  if (refused) return refused
  const valid = parseKey(key)
  if (!valid) return invalid('Not a conventional key')
  return edit(project, (draft) => {
    const index = draft.keyChanges.findIndex((k) => k.tick === tick)
    if (index >= 0) draft.keyChanges[index] = { tick, ...valid }
  })
}

export const removeKeyChange: Command<{ tick: number }> = (project, { tick }) => {
  const refused = checkTarget(project.keyChanges, tick, 'remove', 'key change')
  if (refused) return refused
  return edit(project, (draft) => {
    draft.keyChanges = draft.keyChanges.filter((k) => k.tick !== tick)
  })
}

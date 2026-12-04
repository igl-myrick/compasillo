// Project file schema v1. It checks shape and local rules only; rules that need
// time math or the whole project (layout range, measure starts, unique IDs,
// overlaps) are checked in the renderer's model/ after parsing.
import { z } from 'zod'
import {
  CURRENT_SCHEMA_VERSION,
  HEX_COLOR,
  LIMITS,
  MAX_TICK,
  METER_DENOMINATORS,
  PROJECT_FORMAT_ID,
} from './constants'

/** The 15 conventional key names per mode, 7 flats to 7 sharps, stored in ASCII. */
export const TONICS = {
  major: ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'],
  minor: ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'],
} as const satisfies { major: readonly string[]; minor: readonly string[] }

const tick = z.int().min(0).max(MAX_TICK)
const inRange = ([min, max]: readonly [number, number]) => z.int().min(min).max(max)

const hasTwoDecimals = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6

export const noteSchema = z
  .strictObject({
    id: z.string().min(1),
    pitch: z.int().min(0).max(127),
    startTick: tick,
    durationTicks: z.int().min(1).max(MAX_TICK),
    velocity: inRange(LIMITS.velocity),
    hand: z.enum(['left', 'right']).nullable(),
  })
  .refine((n) => n.startTick + n.durationTicks <= MAX_TICK, {
    error: 'Note ends past the length cap',
    path: ['durationTicks'],
  })

const hexColor = z.string().regex(HEX_COLOR)

export const trackSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  notes: z.array(noteSchema),
  handColors: z.exactOptional(
    z.strictObject({
      left: z.exactOptional(hexColor),
      right: z.exactOptional(hexColor),
      unassigned: z.exactOptional(hexColor),
    }),
  ),
})

export const tempoChangeSchema = z.strictObject({
  tick,
  bpm: z
    .number()
    .min(LIMITS.bpm[0])
    .max(LIMITS.bpm[1])
    .refine(hasTwoDecimals, 'BPM has at most two decimal places'),
})

const meterShape = {
  numerator: z.int().min(1),
  denominator: z.union(METER_DENOMINATORS.map((d) => z.literal(d))),
  groups: z.exactOptional(
    z.array(inRange(LIMITS.groupSize)).min(LIMITS.groupCount[0]).max(LIMITS.groupCount[1]),
  ),
}

const meterRule = (m: { numerator: number; groups?: number[] }) =>
  m.groups === undefined
    ? m.numerator >= LIMITS.numerator[0] && m.numerator <= LIMITS.numerator[1]
    : m.groups.reduce((a, b) => a + b, 0) === m.numerator
const meterRuleMessage = 'Numerator must be 1–31, or equal the sum of its beat groups'

export const meterSchema = z.strictObject(meterShape).refine(meterRule, meterRuleMessage)

export const meterChangeSchema = z
  .strictObject({ tick, ...meterShape })
  .refine(meterRule, meterRuleMessage)

const keyShape = {
  tonic: z.string(),
  mode: z.enum(['major', 'minor']),
}

const keyRule = (k: { tonic: string; mode: 'major' | 'minor' }) =>
  (TONICS[k.mode] as readonly string[]).includes(k.tonic)
const keyRuleMessage = 'Tonic is not a conventional key name for this mode'

export const keySchema = z.strictObject(keyShape).refine(keyRule, keyRuleMessage)

export const keyChangeSchema = z.strictObject({ tick, ...keyShape }).refine(keyRule, keyRuleMessage)

export const showcaseSchema = z.strictObject({
  titleCard: z.boolean(),
  noteNames: z.boolean(),
  guideLines: z.boolean(),
  handBars: z.boolean(),
  effect: z.enum(['none', 'keyGlow']),
  // Any non-empty ID loads, so files from later versions with new presets still open.
  background: z.string().min(1),
  fallSeconds: z.number().min(LIMITS.fallSeconds[0]).max(LIMITS.fallSeconds[1]),
})

/** Non-empty, first marker at tick 0, ticks strictly increasing. */
const markerList = <T extends z.ZodType<{ tick: number }>>(item: T) =>
  z
    .array(item)
    .min(1)
    .refine((list) => list[0]?.tick === 0, 'The first marker must be at tick 0')
    .refine(
      (list) => list.every((m, i) => i === 0 || m.tick > (list[i - 1]?.tick ?? -1)),
      'Marker ticks must be strictly increasing',
    )

export const projectSchemaV1 = z.strictObject({
  format: z.literal(PROJECT_FORMAT_ID),
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  title: z.string().refine((t) => t.trim().length > 0, 'Title must not be empty'),
  composer: z.exactOptional(z.string()),
  arranger: z.exactOptional(z.string()),
  layout: z.union([z.literal(61), z.literal(88), z.literal(128)]),
  tempoChanges: markerList(tempoChangeSchema),
  meterChanges: markerList(meterChangeSchema),
  keyChanges: markerList(keyChangeSchema),
  tracks: z.array(trackSchema).min(1),
  showcase: showcaseSchema,
})

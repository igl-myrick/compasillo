// Zod schemas for renderer → main payloads. Kept apart from ipc.ts so the sandboxed
// preload, which imports ipc.ts, doesn't bundle Zod.
import { z } from 'zod'
import { MAX_MIDI_BYTES, MAX_PATH_LENGTH } from './constants'
import { COMMAND_IDS, US_LABELS } from './shortcuts'

const commandId = z.enum(COMMAND_IDS)

export const menuStateSchema = z.strictObject({
  enabled: z.array(commandId).max(COMMAND_IDS.length),
  checked: z.array(commandId).max(COMMAND_IDS.length),
})

export const textFocusSchema = z.boolean()

export const fullScreenSchema = z.boolean()

export const showcaseStateSchema = z.strictObject({ active: z.boolean(), playing: z.boolean() })

/** Only codes used by position bindings are kept; each label is one short character. */
export const keyLabelsSchema = z
  .record(z.string(), z.string().max(4))
  .transform((labels) =>
    Object.fromEntries(Object.entries(labels).filter(([code]) => code in US_LABELS)),
  )

const MAX_MESSAGE = 2000
/** Generous: a long arrangement is a few megabytes of JSON. */
const MAX_PROJECT_TEXT = 64 * 1024 * 1024
/** Window titles and dialogs show far less than this; the OS clips the rest. */
const MAX_DISPLAY_TITLE = 500

/**
 * Project titles have no length limit, so a long one is shortened for the window title
 * and dialogs rather than rejected.
 */
const displayTitle = z
  .string()
  .max(MAX_PROJECT_TEXT)
  .transform((t) => (t.length > MAX_DISPLAY_TITLE ? `${t.slice(0, MAX_DISPLAY_TITLE)}…` : t))

export const readFileSchema = z.strictObject({ path: z.string().min(1).max(MAX_PATH_LENGTH) })

export const removeRecentSchema = z.strictObject({ path: z.string().min(1).max(MAX_PATH_LENGTH) })

export const saveFileSchema = z.strictObject({
  text: z.string().max(MAX_PROJECT_TEXT),
  saveAs: z.boolean(),
})

const startsWith = (bytes: Uint8Array, signature: readonly number[]): boolean =>
  signature.every((b, i) => bytes[i] === b)

/** "MThd", as every MIDI file starts. */
const MIDI_SIGNATURE = [0x4d, 0x54, 0x68, 0x64]

export const exportMidiSchema = z.strictObject({
  bytes: z
    .instanceof(Uint8Array)
    .refine((bytes) => bytes.length <= MAX_MIDI_BYTES && startsWith(bytes, MIDI_SIGNATURE)),
})

export const documentInfoSchema = z
  .strictObject({
    path: z.string().min(1).max(MAX_PATH_LENGTH).nullable(),
    title: displayTitle,
    dirty: z.boolean(),
  })
  .nullable()

export const confirmUnsavedSchema = z.strictObject({ title: displayTitle })

export const showErrorSchema = z.strictObject({
  message: z.string().max(MAX_MESSAGE),
  detail: z.string().max(MAX_MESSAGE).optional(),
})

export const readSoundfontSchema = z.strictObject({ builtIn: z.boolean() })

export const readSoundfontChunkSchema = z.strictObject({ transfer: z.int().positive() })

export const readThumbnailSchema = z.strictObject({ path: z.string().min(1).max(MAX_PATH_LENGTH) })

const MAX_THUMBNAIL_BYTES = 256 * 1024
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export const thumbnailSaveSchema = z.strictObject({
  path: z.string().min(1).max(MAX_PATH_LENGTH),
  png: z
    .instanceof(Uint8Array)
    .refine((bytes) => bytes.length <= MAX_THUMBNAIL_BYTES && startsWith(bytes, PNG_SIGNATURE)),
})

export { settingsPatchSchema } from './settings-schema'

/** Channels that take no request. */
export const noPayloadSchema = z.undefined()

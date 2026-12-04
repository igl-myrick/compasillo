// Zod schemas for renderer → main payloads. Kept apart from ipc.ts so the sandboxed
// preload, which imports ipc.ts, doesn't bundle Zod.
import { z } from 'zod'
import { COMMAND_IDS, US_LABELS } from './shortcuts'

const commandId = z.enum(COMMAND_IDS)

export const menuStateSchema = z.strictObject({
  enabled: z.array(commandId).max(COMMAND_IDS.length),
  checked: z.array(commandId).max(COMMAND_IDS.length),
})

export const textFocusSchema = z.boolean()

/** Only codes used by position bindings are kept; each label is one short character. */
export const keyLabelsSchema = z
  .record(z.string(), z.string().max(4))
  .transform((labels) =>
    Object.fromEntries(Object.entries(labels).filter(([code]) => code in US_LABELS)),
  )

import type { z } from 'zod'
import type {
  keyChangeSchema,
  keySchema,
  meterChangeSchema,
  meterSchema,
  noteSchema,
  projectSchemaV1,
  showcaseSchema,
  tempoChangeSchema,
  trackSchema,
} from '@shared/project-schema'

export type Project = z.infer<typeof projectSchemaV1>
export type Track = z.infer<typeof trackSchema>
export type Note = z.infer<typeof noteSchema>
export type Hand = Note['hand']
export type TempoChange = z.infer<typeof tempoChangeSchema>
export type Meter = z.infer<typeof meterSchema>
export type MeterChange = z.infer<typeof meterChangeSchema>
export type Key = z.infer<typeof keySchema>
export type KeyChange = z.infer<typeof keyChangeSchema>
export type Layout = Project['layout']
export type ShowcaseSettings = z.infer<typeof showcaseSchema>
export type NewNote = Omit<Note, 'id'>

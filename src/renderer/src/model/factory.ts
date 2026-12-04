import { CURRENT_SCHEMA_VERSION, DEFAULT_BACKGROUND, PROJECT_FORMAT_ID } from '@shared/constants'
import type { IdGenerator } from './ids'
import type { Key, Layout, Meter, Project } from './types'

export type NewProjectOptions = {
  title?: string
  composer?: string
  arranger?: string
  layout?: Layout
  meter?: Meter
  bpm?: number
  key?: Key
}

export const DEFAULT_TITLE = 'Untitled'

export const createProject = (options: NewProjectOptions, newId: IdGenerator): Project => {
  const title = options.title?.trim() ? options.title : DEFAULT_TITLE
  const project: Project = {
    format: PROJECT_FORMAT_ID,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    title,
    layout: options.layout ?? 88,
    tempoChanges: [{ tick: 0, bpm: options.bpm ?? 120 }],
    meterChanges: [{ tick: 0, ...(options.meter ?? { numerator: 4, denominator: 4 }) }],
    keyChanges: [{ tick: 0, ...(options.key ?? { tonic: 'C', mode: 'major' }) }],
    tracks: [{ id: newId(), name: 'Piano', notes: [] }],
    showcase: {
      titleCard: false,
      noteNames: false,
      guideLines: true,
      handBars: false,
      effect: 'none',
      background: DEFAULT_BACKGROUND,
      fallSeconds: 3,
    },
  }
  if (options.composer) project.composer = options.composer
  if (options.arranger) project.arranger = options.arranger
  return project
}

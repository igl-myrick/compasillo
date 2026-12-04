import { CURRENT_SCHEMA_VERSION, DEFAULT_BACKGROUND, PROJECT_FORMAT_ID } from '@shared/constants'
import { projectSchemaV1 } from '@shared/project-schema'
import type { IdGenerator } from './ids'
import { roundBpm } from './time/tempo'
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

/**
 * Text is trimmed (a blank title becomes "Untitled", a blank composer or arranger is
 * left out) and the BPM is rounded to two decimals, as the commands do. Any other
 * option the schema rejects (a BPM out of range, a meter or key that isn't allowed)
 * throws a RangeError: the new-project dialog validates first, so reaching it is a
 * bug, and a project that can't be saved must never be built.
 */
export const createProject = (options: NewProjectOptions, newId: IdGenerator): Project => {
  const composer = options.composer?.trim()
  const arranger = options.arranger?.trim()
  const project: Project = {
    format: PROJECT_FORMAT_ID,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    title: options.title?.trim() || DEFAULT_TITLE,
    layout: options.layout ?? 88,
    tempoChanges: [{ tick: 0, bpm: roundBpm(options.bpm ?? 120) }],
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
  if (composer) project.composer = composer
  if (arranger) project.arranger = arranger

  const parsed = projectSchemaV1.safeParse(project)
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
    throw new RangeError(`Invalid new-project options: ${problems.join('; ')}`)
  }
  return project
}

// Loading and saving project files. Main only moves bytes; parsing and migration
// happen here (D25). loadProject never throws: every failure is a typed error the
// UI turns into wording.
import { CURRENT_SCHEMA_VERSION, PROJECT_FORMAT_ID } from '@shared/constants'
import { projectSchemaV1 } from '@shared/project-schema'
import { migrate, MIGRATIONS, type Migration } from './migrations'
import { repairOverlaps, type OverlapRepair } from './overlap'
import type { Project } from './types'
import { checkInvariants } from './validate'

export type LoadErrorCode =
  'not-json' | 'wrong-format' | 'newer-version' | 'invalid' | 'broken-invariant'

export type LoadResult =
  | { ok: true; project: Project; repairs: OverlapRepair[]; needsSave: boolean }
  | { ok: false; error: { code: LoadErrorCode; details: string[] } }

const fail = (code: LoadErrorCode, details: string[] = []): LoadResult => ({
  ok: false,
  error: { code, details },
})

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e))

const loadUnchecked = (text: string, table: ReadonlyMap<number, Migration>): LoadResult => {
  let raw: unknown
  try {
    // Some text editors save a byte-order mark, which JSON doesn't allow.
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (e) {
    return fail('not-json', [errorMessage(e)])
  }
  // Files are identified by content, never by extension.
  if (!isPlainObject(raw) || raw.format !== PROJECT_FORMAT_ID) return fail('wrong-format')

  const version = raw.schemaVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return fail('invalid', ['schemaVersion: must be a whole number of at least 1'])
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return fail('newer-version', [`schemaVersion ${version} is newer than this app supports`])
  }

  const migrated = migrate(raw, version, table, CURRENT_SCHEMA_VERSION)
  const parsed = projectSchemaV1.safeParse(migrated)
  if (!parsed.success) {
    return fail(
      'invalid',
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    )
  }

  const violations = checkInvariants(parsed.data)
  if (violations.length > 0) {
    return fail(
      'broken-invariant',
      violations.map((v) => v.detail),
    )
  }

  const { project, repairs } = repairOverlaps(parsed.data)
  return {
    ok: true,
    project,
    repairs,
    needsSave: repairs.length > 0 || version < CURRENT_SCHEMA_VERSION,
  }
}

export const loadProject = (
  text: string,
  table: ReadonlyMap<number, Migration> = MIGRATIONS,
): LoadResult => {
  try {
    return loadUnchecked(text, table)
  } catch (e) {
    // A missing or failing migration is a bug, not a user error, but opening a
    // file must still never crash the app.
    return fail('invalid', [errorMessage(e)])
  }
}

/**
 * 2-space JSON, LF, trailing newline. Serializes the schema's output, whose key
 * order follows the schema at every level, so a project always gives the same bytes.
 */
export const serializeProject = (project: Project): string =>
  `${JSON.stringify(projectSchemaV1.parse(project), null, 2)}\n`

// Schema migrations. Each entry upgrades a raw object from the version it is keyed
// by to the next one. Every schema change adds one, plus a fixture of the old
// version and a test (CLAUDE.md). v1 is the first version, so the table is empty.

export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>

export const MIGRATIONS: ReadonlyMap<number, Migration> = new Map()

export class MissingMigrationError extends Error {
  constructor(readonly fromVersion: number) {
    super(`No migration from schema version ${fromVersion}`)
    this.name = 'MissingMigrationError'
  }
}

export const migrate = (
  raw: Record<string, unknown>,
  from: number,
  table: ReadonlyMap<number, Migration>,
  to: number,
): Record<string, unknown> => {
  let current = raw
  for (let version = from; version < to; version++) {
    const step = table.get(version)
    if (!step) throw new MissingMigrationError(version)
    current = step(current)
  }
  return current
}

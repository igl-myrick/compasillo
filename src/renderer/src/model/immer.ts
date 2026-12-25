// The one place Immer is configured for the model. Every command module imports
// this, so patches are enabled before any command runs.
import { enablePatches, produceWithPatches, type Draft } from 'immer'
import type { CommandResult } from './commands/types'
import type { Project } from './types'

enablePatches()

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/**
 * Whether two versions of the model hold the same values. Immer reuses every part an
 * edit didn't touch, so only the rewritten parts are looked at.
 */
const sameValues = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) if (!sameValues(a[key], b[key])) return false
  return true
}

/**
 * Runs one edit and packages it as a successful command result. An edit that leaves
 * every value as it was has no patches, so it never becomes an undo step: Immer alone
 * makes a patch for an equal value in a new object.
 */
export const edit = (
  project: Project,
  recipe: (draft: Draft<Project>) => void,
  createdIds: string[] = [],
): CommandResult => {
  const [next, patches, inversePatches] = produceWithPatches(project, recipe)
  if (sameValues(project, next)) {
    return { ok: true, project, patches: [], inversePatches: [], createdIds }
  }
  return { ok: true, project: next, patches, inversePatches, createdIds }
}

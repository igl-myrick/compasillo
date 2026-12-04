// The one place Immer is configured for the model. Every command module imports
// this, so patches are enabled before any command runs.
import { enablePatches, produceWithPatches, type Draft } from 'immer'
import type { CommandResult } from './commands/types'
import type { Project } from './types'

enablePatches()

/** Runs one edit and packages it as a successful command result. */
export const edit = (
  project: Project,
  recipe: (draft: Draft<Project>) => void,
  createdIds: string[] = [],
): CommandResult => {
  const [next, patches, inversePatches] = produceWithPatches(project, recipe)
  return { ok: true, project: next, patches, inversePatches, createdIds }
}

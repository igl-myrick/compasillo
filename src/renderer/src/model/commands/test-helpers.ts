// Shared setup for command tests.
import { applyPatches } from 'immer'
import { expect } from 'vitest'
import '../immer'
import { createProject } from '../factory'
import { sequentialIds } from '../ids'
import type { Note, Project } from '../types'
import type { CommandContext, CommandResult } from './types'

export const ctx = (): CommandContext => ({ newId: sequentialIds('n') })

export const note = (
  id: string,
  pitch: number,
  startTick: number,
  durationTicks: number,
  hand: Note['hand'] = null,
): Note => ({ id, pitch, startTick, durationTicks, velocity: 80, hand })

export const projectWith = (notes: Note[]): Project => {
  const p = createProject({}, sequentialIds('t'))
  const track = p.tracks[0]
  if (!track) throw new Error('fixture')
  track.notes = notes
  return p
}

export const notesOf = (p: Project): Note[] => p.tracks[0]?.notes ?? []

/** Asserts success and that the inverse patches restore the original. */
export const expectOk = (original: Project, result: CommandResult): Project => {
  if (!result.ok) throw new Error(`Command refused: ${JSON.stringify(result)}`)
  expect(applyPatches(result.project, result.inversePatches)).toEqual(original)
  expect(applyPatches(original, result.patches)).toEqual(result.project)
  return result.project
}

/** Asserts a refusal and that the input project was left alone. */
export const expectRefused = (original: Project, run: (p: Project) => CommandResult) => {
  const snapshot = JSON.stringify(original)
  const result = run(original)
  expect(result.ok).toBe(false)
  expect('project' in result).toBe(false)
  expect(JSON.stringify(original)).toBe(snapshot)
  return result
}

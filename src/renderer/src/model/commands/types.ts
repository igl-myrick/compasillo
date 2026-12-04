import type { Patch } from 'immer'
import type { IdGenerator } from '../ids'
import type { Project } from '../types'

export type CommandContext = { newId: IdGenerator }

export type MarkerCollision = { type: 'meter' | 'key'; fromTick: number; toTick: number }

export type CommandResult =
  | {
      ok: true
      project: Project
      patches: Patch[]
      inversePatches: Patch[]
      createdIds: string[]
    }
  | { ok: false; reason: 'overlap' | 'out-of-range'; noteIds: string[]; newNoteIndexes: number[] }
  | { ok: false; reason: 'invalid'; detail: string }
  | { ok: false; reason: 'not-measure-start'; tick: number }
  | { ok: false; reason: 'marker-collision'; markers: MarkerCollision[] }

export type Command<A> = (project: Project, args: A, ctx: CommandContext) => CommandResult

export const invalid = (detail: string): CommandResult => ({
  ok: false,
  reason: 'invalid',
  detail,
})

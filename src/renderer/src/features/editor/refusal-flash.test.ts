import { afterEach, describe, expect, it } from 'vitest'
import { moveNotes } from '../../model/commands/notes'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import type { Note } from '../../model/types'
import { tryEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { clearRefusalFlash, flashRefusal, getRefusalFlash, messageAnchorIds } from './refusal-flash'

const note = (id: string, pitch: number, startTick: number): Note => ({
  id,
  pitch,
  startTick,
  durationTicks: 480,
  velocity: 80,
  hand: null,
})

afterEach(() => {
  clearRefusalFlash()
  useProjectStore.getState().closeProject()
})

describe('flashRefusal', () => {
  it('flashes the hit notes for about a second with the message', () => {
    const project = createProject({}, sequentialIds('t'))
    const track = project.tracks[0]
    if (!track) throw new Error('no track')
    track.notes = [note('a', 60, 0), note('b', 62, 480)]
    useProjectStore.getState().openProject(project)
    useSelectionStore.getState().setSelection(['a'])
    const result = tryEdit(moveNotes, { noteIds: ['a'], deltaTick: 480, deltaPitch: 2 })
    const before = performance.now()
    flashRefusal(result, 'selection')
    const flash = getRefusalFlash()
    expect([...(flash?.ids ?? [])]).toEqual(['b'])
    expect(flash?.message).toBe('Would overlap another D4')
    expect((flash?.until ?? 0) - before).toBeGreaterThanOrEqual(1000)
    expect((flash?.until ?? 0) - before).toBeLessThan(1100)
  })

  it('ignores a successful result', () => {
    flashRefusal(
      {
        ok: true,
        project: createProject({}, sequentialIds('p')),
        patches: [],
        inversePatches: [],
        createdIds: [],
      },
      'selection',
    )
    expect(getRefusalFlash()).toBeNull()
  })
})

describe('messageAnchorIds', () => {
  const flashIds = new Set(['hit'])

  it('anchors to the selection when there is one', () => {
    expect([...messageAnchorIds(['a', 'b'], flashIds)]).toEqual(['a', 'b'])
  })

  it('anchors to the flashed notes when nothing is selected', () => {
    expect(messageAnchorIds([], flashIds)).toBe(flashIds)
  })
})

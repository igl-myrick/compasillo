import { LAYOUT_RANGES } from '@shared/constants'
import { beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../../model/factory'
import { emptyHistory } from '../../model/history'
import { sequentialIds } from '../../model/ids'
import type { Project } from '../../model/types'
import { layoutCanvas, viewParams } from '../../render/viewport'
import { undoEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { addChangeTarget, changesAt, removeMarker } from './marker-actions'

const open = (edit: (p: Project) => void = () => {}): void => {
  const p = createProject({}, sequentialIds('t'))
  edit(p)
  useProjectStore.getState().commit(p, emptyHistory())
}

const project = (): Project => {
  const p = useProjectStore.getState().project
  if (!p) throw new Error('no project')
  return p
}

const view = (scrollTick: number) => {
  const layout = layoutCanvas('falling', { width: 880, height: 600 }, LAYOUT_RANGES[88])
  return viewParams(
    { orientation: 'falling', pxPerTick: 0.1, scrollTick, pitchScrollPx: 0 },
    layout,
  )
}

describe('marker actions', () => {
  beforeEach(() => {
    open((p) => {
      p.meterChanges.push({ tick: 3840, numerator: 3, denominator: 4 })
    })
  })

  it('lists the changes at a tick', () => {
    expect(changesAt(project(), 3840)).toEqual({
      meter: { tick: 3840, numerator: 3, denominator: 4 },
    })
    expect(Object.keys(changesAt(project(), 0)).sort()).toEqual(['key', 'meter', 'tempo'])
  })

  it('never removes measure 1’s markers', () => {
    const before = project()
    expect(removeMarker('meter', 0).ok).toBe(false)
    expect(project()).toBe(before)
  })

  it('removes a change in one undo step', () => {
    expect(removeMarker('meter', 3840).ok).toBe(true)
    expect(changesAt(project(), 3840)).toEqual({})
    undoEdit()
    expect(changesAt(project(), 3840).meter).toBeDefined()
  })

  it('adds at the insertion point’s measure', () => {
    expect(addChangeTarget(project(), { tick: 2000, pitch: 60 }, view(0))).toEqual({
      measure: 2,
      tick: 1920,
    })
  })

  it('adds at the first visible downbeat without an insertion point', () => {
    expect(addChangeTarget(project(), null, view(3840))).toEqual({ measure: 3, tick: 3840 })
    expect(addChangeTarget(project(), null, view(3000))).toEqual({ measure: 3, tick: 3840 })
  })
})

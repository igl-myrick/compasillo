import { beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import { setLayout } from '../model/commands/project'
import { performEdit, undoEdit } from './editing'
import { useProjectStore } from './project-store'
import { useViewStore } from './view-store'

const view = () => useViewStore.getState()

describe('new-note length', () => {
  beforeEach(() => {
    view().setGrid('eighth')
    view().setNewNoteTicks(480)
  })

  it('is a quarter to start', () => {
    expect(useViewStore.getInitialState().newNoteTicks).toBe(480)
  })

  it('takes the length that was set', () => {
    view().setNewNoteTicks(720)
    expect(view().newNoteTicks).toBe(720)
  })

  it('is not changed by a grid pick', () => {
    view().setNewNoteTicks(720)
    view().setGrid('quarter')
    expect(view().newNoteTicks).toBe(720)
  })

  it('survives opening another arrangement, like the grid', () => {
    view().setNewNoteTicks(720)
    view().resetForProject(createProject({}, sequentialIds('v')))
    expect(view().newNoteTicks).toBe(720)
  })
})

describe('active hand', () => {
  it('is the right hand to start', () => {
    expect(useViewStore.getInitialState().activeHand).toBe('right')
  })

  it('survives opening another project', () => {
    view().setActiveHand('left')
    view().resetForProject(createProject({}, sequentialIds('h')))
    expect(view().activeHand).toBe('left')
    view().setActiveHand('right')
  })
})

describe('changing the keyboard layout', () => {
  it('lays the canvas out again, on undo too, and keeps the pitch scroll in range', () => {
    const p = createProject({ layout: 128 }, sequentialIds('l'))
    useProjectStore.getState().openProject(p)
    view().setCanvasSize({ width: 1000, height: 600 })
    view().resetForProject(p)
    view().setOrientation('roll')
    view().scrollPitch(100_000)
    const scrolled = view().pitchScrollPx

    expect(performEdit(setLayout, { layout: 61 }).ok).toBe(true)
    expect(view().canvasLayout?.pitch).toMatchObject({ low: 36, high: 96 })
    expect(view().pitchScrollPx).toBeLessThan(scrolled)

    undoEdit()
    expect(view().canvasLayout?.pitch).toMatchObject({ low: 0, high: 127 })
    useProjectStore.getState().closeProject()
  })
})

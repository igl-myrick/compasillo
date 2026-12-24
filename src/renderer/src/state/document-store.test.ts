import { beforeEach, describe, expect, it } from 'vitest'
import { addNotes } from '../model/commands/notes'
import { createProject } from '../model/factory'
import { sequentialIds } from '../model/ids'
import type { Project } from '../model/types'
import { isDirty, startArrangement, useDocumentStore } from './document-store'
import { performEdit, redoEdit, undoEdit } from './editing'
import { useProjectStore } from './project-store'
import { useSelectionStore } from './selection-store'
import { useUiStore } from './ui-store'

const fresh = (): Project => createProject({}, sequentialIds('d'))

const trackId = (): string => useProjectStore.getState().project?.tracks[0]?.id ?? ''

const place = (pitch: number, startTick = 0): void => {
  const result = performEdit(addNotes, {
    trackId: trackId(),
    notes: [{ pitch, startTick, durationTicks: 480, velocity: 80, hand: null }],
  })
  if (!result.ok) throw new Error('edit refused')
}

const doc = () => useDocumentStore.getState()

describe('document store', () => {
  beforeEach(() => {
    useProjectStore.getState().closeProject()
    doc().reset()
  })

  it('a new arrangement is unsaved until it is saved', () => {
    startArrangement(fresh())
    expect(isDirty()).toBe(true)
    doc().markSaved('/a.cmps')
    expect(isDirty()).toBe(false)
    expect(doc().path).toBe('/a.cmps')
  })

  it('opening an arrangement closes a dialog left open', () => {
    useUiStore.getState().openDialog('newArrangement')
    startArrangement(fresh(), { path: '/a.cmps', needsSave: false })
    expect(useUiStore.getState().dialog).toBeNull()
  })

  // Main remembers path and title together, so a mixed pair would rename the old file
  // in the recent list.
  it.each([undefined, { path: '/new.cmps', needsSave: false }])(
    'never pairs the old path with the new title (opened: %j)',
    (opened) => {
      startArrangement(createProject({ title: 'Old' }, sequentialIds('o')), {
        path: '/old.cmps',
        needsSave: false,
      })
      const seen: string[] = []
      const record = (): void => {
        const title = useProjectStore.getState().project?.title ?? ''
        seen.push(`${doc().path ?? '-'} ${title}`)
      }
      const stop = [useProjectStore.subscribe(record), useDocumentStore.subscribe(record)]
      startArrangement(createProject({ title: 'New' }, sequentialIds('n')), opened)
      stop.forEach((off) => {
        off()
      })
      expect(seen).not.toContain('/old.cmps New')
      expect(seen).not.toContain('/new.cmps Old')
      expect(seen.at(-1)).toBe(`${opened?.path ?? '-'} New`)
    },
  )

  it('opens the editor on the new arrangement', () => {
    const p = fresh()
    startArrangement(p)
    expect(useProjectStore.getState().project).toBe(p)
    expect(useUiStore.getState().screen).toBe('editor')
  })

  it('an opened file is clean unless loading changed it', () => {
    startArrangement(fresh(), { path: '/b.cmps', needsSave: false })
    expect(isDirty()).toBe(false)
    expect(doc().path).toBe('/b.cmps')
    startArrangement(fresh(), { path: '/c.cmps', needsSave: true })
    expect(isDirty()).toBe(true)
    doc().markSaved('/c.cmps')
    expect(isDirty()).toBe(false)
  })

  describe('the save point (Review Focus 2)', () => {
    beforeEach(() => {
      startArrangement(fresh())
      place(60)
      doc().markSaved('/a.cmps')
    })

    it('save, edit → unsaved; undo → clean', () => {
      place(62)
      expect(isDirty()).toBe(true)
      undoEdit()
      expect(isDirty()).toBe(false)
    })

    it('save, undo, redo → clean', () => {
      undoEdit()
      expect(isDirty()).toBe(true)
      redoEdit()
      expect(isDirty()).toBe(false)
    })

    it('save, undo, a different edit → unsaved, though the history is as long', () => {
      undoEdit()
      place(64)
      expect(useProjectStore.getState().history.past).toHaveLength(1)
      expect(isDirty()).toBe(true)
    })

    it('saving with an empty history, then editing and undoing, is clean', () => {
      startArrangement(fresh())
      doc().markSaved('/e.cmps')
      place(60)
      undoEdit()
      expect(isDirty()).toBe(false)
    })
  })

  it('a refused edit after saving leaves it clean', () => {
    startArrangement(fresh())
    place(60)
    doc().markSaved('/a.cmps')
    expect(() => {
      place(60)
    }).toThrow('edit refused')
    expect(isDirty()).toBe(false)
  })

  it('selection-only changes leave it clean', () => {
    startArrangement(fresh())
    place(60)
    doc().markSaved('/a.cmps')
    useSelectionStore.getState().setSelection([])
    useSelectionStore.getState().clear()
    expect(isDirty()).toBe(false)
  })

  it('reset forgets the path', () => {
    startArrangement(fresh(), { path: '/b.cmps', needsSave: false })
    doc().reset()
    expect(doc().path).toBeNull()
  })
})

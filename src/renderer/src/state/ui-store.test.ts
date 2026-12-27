import { beforeEach, describe, expect, it } from 'vitest'
import { importReport } from '../midi/testing/import-report'
import { commandsBlocked, markerPopoverOf, openDrawerOf, splitOf, useUiStore } from './ui-store'

const ui = () => useUiStore.getState()
const anchor = { x: 0, y: 0, width: 0, height: 0 }
const openTab = (): void => {
  ui().openMarkerPopover({ kind: 'tab', measure: 1, tick: 0, anchor })
}
const openEditor = (kind: 'tempo' | 'meter' | 'key'): void => {
  ui().openMarkerPopover({ kind, measure: 1, tick: 0, existing: true, anchor })
}
/** What each part of the screen would show. */
const shown = () => ({
  drawer: openDrawerOf(ui()),
  split: splitOf(ui())?.pitch ?? null,
  marker: markerPopoverOf(ui())?.kind ?? null,
})
const NOTHING = { drawer: null, split: null, marker: null }

beforeEach(() => {
  ui().closeDialog()
  ui().setScreen('editor')
})

describe('the open panel', () => {
  it('is only ever one: opening another replaces it', () => {
    ui().toggleDrawer('look')
    expect(shown()).toEqual({ ...NOTHING, drawer: 'look' })
    ui().openSplit(60)
    expect(shown()).toEqual({ ...NOTHING, split: 60 })
    openTab()
    expect(shown()).toEqual({ ...NOTHING, marker: 'tab' })
    ui().toggleDrawer('project')
    expect(shown()).toEqual({ ...NOTHING, drawer: 'project' })
    ui().toggleDrawer('project')
    expect(shown()).toEqual(NOTHING)
  })

  it('closing one kind leaves the others alone', () => {
    ui().toggleDrawer('look')
    ui().closePanel('split')
    ui().closePanel('marker')
    expect(shown()).toEqual({ ...NOTHING, drawer: 'look' })
    ui().closePanel('drawer')
    expect(shown()).toEqual(NOTHING)
  })

  it('the split pitch changes only while Split is open', () => {
    ui().setSplitPitch(64)
    expect(shown()).toEqual(NOTHING)
    ui().openSplit(60)
    ui().setSplitPitch(64)
    expect(shown()).toEqual({ ...NOTHING, split: 64 })
  })

  it('closes when the screen changes', () => {
    openTab()
    ui().setScreen('start')
    expect(shown()).toEqual(NOTHING)
  })
})

describe('opening a dialog', () => {
  it('closes a popover, so Esc reaches the dialog', () => {
    openEditor('tempo')
    ui().openDialog('settings')
    expect(shown()).toEqual(NOTHING)
    ui().closeDialog()
    ui().openSplit(60)
    ui().openDialog('settings')
    expect(shown()).toEqual(NOTHING)
  })

  it('leaves a drawer open', () => {
    ui().toggleDrawer('look')
    ui().openDialog('settings')
    expect(shown()).toEqual({ ...NOTHING, drawer: 'look' })
  })
})

describe('commandsBlocked', () => {
  it('is true under anything modal: a dialog or the meter editor', () => {
    expect(commandsBlocked(ui())).toBe(false)
    openEditor('meter')
    expect(commandsBlocked(ui())).toBe(true)
    ui().openDialog('settings')
    expect(commandsBlocked(ui())).toBe(true)
  })

  it('is false under a drawer and the other popovers', () => {
    ui().toggleDrawer('look')
    expect(commandsBlocked(ui())).toBe(false)
    ui().openSplit(60)
    expect(commandsBlocked(ui())).toBe(false)
    openEditor('tempo')
    expect(commandsBlocked(ui())).toBe(false)
  })
})

describe('opening Showcase', () => {
  it('closes what floats over the Editor and remembers where it came from', () => {
    ui().toggleDrawer('look')
    ui().openShowcase('editor')
    expect(ui().screen).toBe('showcase')
    expect(ui().showcaseFrom).toBe('editor')
    expect(shown()).toEqual(NOTHING)
    ui().openDialog('settings')
    ui().openShowcase('start')
    expect(ui().dialog).toBeNull()
    expect(ui().showcaseFrom).toBe('start')
  })
})

describe('the notice at the top of the Editor', () => {
  const report = importReport({ notes: 3 })
  const notices = () => [ui().banner, ui().importReport]

  it('is one or the other: showing either clears the first', () => {
    ui().showBanner('Repaired')
    ui().showImportReport(report)
    expect(notices()).toEqual([null, report])
    ui().showBanner('Repaired')
    expect(notices()).toEqual(['Repaired', null])
  })

  it('is dismissed either way, and gone on the start screen', () => {
    ui().showImportReport(report)
    ui().dismissBanner()
    expect(notices()).toEqual([null, null])
    ui().showImportReport(report)
    ui().setScreen('start')
    expect(notices()).toEqual([null, null])
  })

  it('outlasts Showcase, so an import straight into it still has its report', () => {
    ui().showImportReport(report)
    ui().openShowcase('start')
    ui().setScreen('editor')
    expect(notices()).toEqual([null, report])
  })
})
